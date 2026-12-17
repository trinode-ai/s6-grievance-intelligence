"""Consumer Portal REST API: Dashboard, Live AI Preview, Dual-Location Complaint Submission, Tracking & Follow-ups."""

from __future__ import annotations

import json
import uuid
from datetime import datetime
from pathlib import Path

from flask import Blueprint, g, jsonify, request
from werkzeug.utils import secure_filename

from .ai_engine import (
    REGULATORY_CATEGORIES,
    classifier_singleton,
    estimator_singleton,
    prism_v2_adapter,
    router_singleton,
)
from .auth import require_consumer
from .database import UPLOAD_DIR, get_db

consumer_bp = Blueprint("consumer_bp", __name__, url_prefix="/api/consumer")

DIVISION_COORDS: dict[str, tuple[float, float]] = {
    "Bhubaneswar Central": (20.2961, 85.8245),
    "Cuttack City": (20.4625, 85.8830),
    "Khordha Rural": (20.1824, 85.6161),
    "Puri Coastal": (19.8135, 85.8312),
}

ALLOWED_EXT = {".png", ".jpg", ".jpeg", ".webp", ".pdf", ".txt"}


def _save_upload(file_storage) -> tuple[str, str]:
    if not file_storage or not file_storage.filename:
        return "", ""
    orig_name = secure_filename(file_storage.filename)
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXT:
        return "", ""
    stored_name = f"{uuid.uuid4().hex[:12]}_{orig_name}"
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    file_storage.save(str(UPLOAD_DIR / stored_name))
    return stored_name, orig_name


@consumer_bp.route("/categories", methods=["GET"])
def list_categories():
    conn = get_db()
    try:
        rules = [dict(r) for r in conn.execute("SELECT * FROM response_time_rules ORDER BY id").fetchall()]
        return jsonify({
            "categories": REGULATORY_CATEGORIES,
            "consumer_categories": [
                "Domestic",
                "Commercial",
                "Industrial",
                "Agricultural",
                "Institutional / Essential Services",
            ],
            "divisions": list(DIVISION_COORDS.keys()),
            "rules": rules,
        })
    finally:
        conn.close()


@consumer_bp.route("/ai-preview", methods=["POST"])
@require_consumer
def ai_preview():
    data = request.get_json(force=True) or {}
    desc = (data.get("description") or "").strip()
    user_cat = (data.get("user_selected_category") or "").strip() or None
    cons_cat = (data.get("consumer_category") or "Domestic").strip()

    cls_res = classifier_singleton.classify(
        description=desc,
        user_selected_category=user_cat,
        consumer_category=cons_cat,
    )
    priority = "Critical / Safety" if cls_res["is_safety_critical"] else (
        "High" if cls_res["effective_category"] == "Power interruption" or cons_cat == "Institutional / Essential Services"
        else ("Medium" if cls_res["effective_category"] in ("Voltage-related problems", "Load shedding", "Reconnection") else "Low")
    )
    return jsonify({
        **cls_res,
        "determined_priority": priority,
    })


@consumer_bp.route("/dashboard", methods=["GET"])
@require_consumer
def consumer_dashboard():
    cid = g.consumer["consumer_db_id"]
    conn = get_db()
    try:
        complaints = [
            dict(r) for r in conn.execute("""
                SELECT c.*, o.name AS assigned_office_name
                FROM complaints c
                LEFT JOIN offices o ON o.id = c.assigned_office_id
                WHERE c.consumer_id = ?
                ORDER BY c.id DESC
            """, (cid,)).fetchall()
        ]

        total = len(complaints)
        pending = sum(1 for c in complaints if c["current_status"] in ("Submitted", "AI Classified", "Assigned to Office"))
        processing = sum(1 for c in complaints if c["current_status"] in ("Under Investigation", "Technician Assigned", "Reopened"))
        resolved = sum(1 for c in complaints if c["current_status"] == "Resolved")

        recent_updates = [
            dict(r) for r in conn.execute("""
                SELECT h.id, h.status_to, h.actor_type, h.action_title, h.remarks, h.created_at,
                       c.ticket_id, c.final_category
                FROM complaint_history h
                JOIN complaints c ON c.id = h.complaint_id
                WHERE c.consumer_id = ? AND h.is_internal = 0
                ORDER BY h.id DESC
                LIMIT 10
            """, (cid,)).fetchall()
        ]

        notifications = [
            dict(r) for r in conn.execute("""
                SELECT n.*, c.ticket_id
                FROM notifications n
                LEFT JOIN complaints c ON c.id = n.complaint_id
                WHERE n.recipient_type = 'consumer' AND n.recipient_id = ?
                ORDER BY n.id DESC
                LIMIT 15
            """, (cid,)).fetchall()
        ]

        return jsonify({
            "stats": {
                "total_submitted": total,
                "pending_count": pending,
                "processing_count": processing,
                "resolved_count": resolved,
            },
            "recent_updates": recent_updates,
            "notifications": notifications,
            "complaints": complaints,
        })
    finally:
        conn.close()


@consumer_bp.route("/complaints", methods=["POST"])
@require_consumer
def register_complaint():
    # Accept both JSON and multipart/form-data
    if request.content_type and "multipart/form-data" in request.content_type:
        form = request.form
        data = {k: form.get(k) for k in form.keys()}
        upload_file = request.files.get("attachment")
    else:
        data = request.get_json(force=True) or {}
        upload_file = None

    cid = g.consumer["consumer_db_id"]
    conn = get_db()
    try:
        c_row = conn.execute("SELECT * FROM consumers WHERE id = ?", (cid,)).fetchone()
        if not c_row:
            return jsonify({"error": "Authenticated consumer profile not found."}), 404

        description = (data.get("description") or "").strip()
        if len(description) < 8:
            return jsonify({"error": "Please enter a clear complaint description (at least 8 characters)."}), 400

        consumer_category = (data.get("consumer_category") or c_row["default_consumer_category"] or "Domestic").strip()
        user_selected_category = (data.get("user_selected_category") or "").strip() or None
        if user_selected_category == "AUTO":
            user_selected_category = None

        is_diff_raw = data.get("is_different_location")
        is_different_location = 1 if str(is_diff_raw).lower() in ("1", "true", "yes") else 0

        def _parse_float(val):
            try:
                return float(val) if val not in (None, "", "null", "undefined") else None
            except (TypeError, ValueError):
                return None

        curr_lat = _parse_float(data.get("consumer_curr_lat"))
        curr_lng = _parse_float(data.get("consumer_curr_lng"))
        curr_addr = (data.get("consumer_curr_address") or "").strip()

        problem_division = (data.get("problem_division") or "Bhubaneswar Central").strip()
        if problem_division not in DIVISION_COORDS:
            problem_division = "Bhubaneswar Central"

        problem_address = (data.get("problem_address") or "").strip()
        problem_area = (data.get("problem_area") or "").strip()
        segment_rural_urban = (data.get("segment_rural_urban") or "Urban").strip()

        prob_lat = _parse_float(data.get("problem_lat"))
        prob_lng = _parse_float(data.get("problem_lng"))

        # If reporting at current location and problem coords not separately overridden, inherit current coords/address
        if not is_different_location:
            if prob_lat is None and curr_lat is not None:
                prob_lat = curr_lat
            if prob_lng is None and curr_lng is not None:
                prob_lng = curr_lng
            if not problem_address and curr_addr:
                problem_address = curr_addr

        if not problem_address:
            return jsonify({"error": "Please provide the complaint/problem location address (geolocation or manual entry)."}), 400

        # If browser geolocation was denied and user entered manual address without map pin, fallback to division coordinates
        if prob_lat is None or prob_lng is None:
            prob_lat, prob_lng = DIVISION_COORDS[problem_division]

        # Authoritative registration timestamp
        now_dt = datetime.now()
        reg_iso = now_dt.isoformat(timespec="seconds")

        # 1. AI Module 1: Classification + Safety Hazard Gate (+ Trained PRISM v2 Bundle if present)
        cls_res = classifier_singleton.classify(
            description=description,
            user_selected_category=user_selected_category,
            consumer_category=consumer_category,
            channel="Consumer Web Portal",
        )

        # Query live section/division volume counts for PRISM v2 burst features
        trained_res = None
        if prism_v2_adapter.is_loaded:
            sec_1h_cnt = int(conn.execute("""
                SELECT COUNT(*) FROM complaints
                WHERE problem_area = ? AND datetime(registered_at) >= datetime(?, '-1 hour')
            """, (problem_area or problem_division, reg_iso)).fetchone()[0]) + 1
            sec_day_cnt = int(conn.execute("""
                SELECT COUNT(*) FROM complaints
                WHERE problem_area = ? AND datetime(registered_at) >= datetime(?, '-1 day')
            """, (problem_area or problem_division, reg_iso)).fetchone()[0]) + 1
            div_day_cnt = int(conn.execute("""
                SELECT COUNT(*) FROM complaints
                WHERE problem_division = ? AND datetime(registered_at) >= datetime(?, '-1 day')
            """, (problem_division, reg_iso)).fetchone()[0]) + 1

            trained_res = prism_v2_adapter.predict(
                registered_at=now_dt,
                source="Consumer Web Portal",
                division=problem_division,
                section=problem_area or problem_division,
                segment_rural_urban=segment_rural_urban,
                category_hint=user_selected_category or cls_res["effective_category"],
                sec_15m_count=min(sec_1h_cnt, 1),
                sec_1h_count=sec_1h_cnt,
                sec_day_count=sec_day_cnt,
                subdiv_1h_count=sec_1h_cnt,
                div_day_count=div_day_cnt,
            )
            if trained_res:
                # Preserve Dedicated Safety Hazard Gate; enrich with trained model signals
                if trained_res["model_emergency_flag"]:
                    cls_res["is_safety_critical"] = True
                    if "PRISM v2 Emergency Classifier Alert" not in cls_res["safety_hazards"]:
                        cls_res["safety_hazards"].append("PRISM v2 Emergency Classifier Alert")
                cls_res["model_label"] = trained_res["model_label"]
                cls_res["confidence_score"] = trained_res["confidence_score"]
                cls_res["needs_manual_verification"] = (
                    not trained_res["prism_auto_routed"]
                ) or cls_res["is_safety_critical"]
                cls_res["explanation_text"] = (
                    f"{trained_res['model_label']}: raw_type='{trained_res['raw_model_type']}', "
                    f"raw_office='{trained_res['raw_model_office']}', "
                    f"PRISM tau={trained_res['prism_tau']:.2f} | " + cls_res["explanation_text"]
                )

        final_cat = cls_res["effective_category"]

        # 2. Fetch configurable Regulatory SLA & Office active workloads
        rule_row = conn.execute(
            "SELECT * FROM response_time_rules WHERE category_name = ?",
            (final_cat,),
        ).fetchone()
        is_rural = segment_rural_urban.lower() == "rural"
        official_sla_hours = float(
            (rule_row["sla_hours_rural"] if is_rural else rule_row["sla_hours_urban"])
            if rule_row else 24.0
        )

        offices = [
            dict(r) for r in conn.execute("""
                SELECT o.*,
                       (SELECT COUNT(*) FROM complaints c
                        WHERE c.assigned_office_id = o.id AND c.current_status != 'Resolved') AS active_workload
                FROM offices o
            """).fetchall()
        ]

        # 3. AI Module 2: Intelligent Routing (strictly using ACTUAL PROBLEM LOCATION!)
        rt_res = router_singleton.route(
            category=final_cat,
            problem_lat=prob_lat,
            problem_lng=prob_lng,
            problem_division=problem_division,
            consumer_category=consumer_category,
            is_safety_critical=cls_res["is_safety_critical"],
            offices=offices,
        )
        rec_office = rt_res["recommended_office"]
        office_id = rec_office["id"] if rec_office else None

        # 4. AI Module 3: Resolution-Time & Deadline-Risk Estimation
        hist_row = conn.execute("""
            SELECT COUNT(*) AS cnt,
                   AVG((julianday(resolved_at) - julianday(registered_at)) * 24.0) AS avg_hrs
            FROM complaints
            WHERE final_category = ? AND current_status = 'Resolved' AND resolved_at IS NOT NULL
        """, (final_cat,)).fetchone()
        hist_cnt = int(hist_row["cnt"] or 0)
        hist_avg = float(hist_row["avg_hrs"]) if hist_row["avg_hrs"] is not None else None

        est_res = estimator_singleton.estimate(
            category=final_cat,
            registered_at=now_dt,
            official_sla_hours=official_sla_hours,
            is_rural=is_rural,
            consumer_category=consumer_category,
            is_safety_critical=cls_res["is_safety_critical"],
            office_workload=int(rec_office["active_workload"]) if rec_office else 4,
            technician_count=int(rec_office["technician_count"]) if rec_office else 4,
            current_status="Submitted",
            historical_avg_hours=hist_avg,
            historical_sample_count=hist_cnt,
            now=now_dt,
        )

        # If trained PRISM v2 log1p regressor is loaded, use its predicted resolution hours!
        if trained_res and trained_res.get("predicted_resolution_hours"):
            from datetime import timedelta
            t_hrs = float(trained_res["predicted_resolution_hours"])
            est_res["estimated_hours"] = t_hrs
            est_res["predicted_resolution_at"] = (now_dt + timedelta(hours=t_hrs)).isoformat(timespec="seconds")
            est_res["deadline_diff_hours"] = round(official_sla_hours - t_hrs, 1)
            est_res["estimate_basis"] = f"{trained_res['model_label']} (log1p LGBMRegressor)"

        # When uncertain/ambiguous or safety-critical, keep at 'AI Classified' flagged for immediate human verification;
        # otherwise auto-advance to 'Assigned to Office'
        initial_status = "AI Classified" if cls_res["needs_manual_verification"] else "Assigned to Office"

        next_seq = int(conn.execute("SELECT COALESCE(MAX(id), 0) + 1001 FROM complaints").fetchone()[0])
        ticket_id = f"ECMS-{now_dt.year}-{next_seq}"

        stored_file, orig_file = _save_upload(upload_file)

        cur = conn.execute("""
            INSERT INTO complaints (
                ticket_id, consumer_id, consumer_account_id, consumer_name, consumer_mobile, consumer_email,
                consumer_category, channel, description, user_selected_category, final_category,
                priority, is_safety_critical, safety_hazards_json,
                consumer_curr_lat, consumer_curr_lng, consumer_curr_address, is_different_location,
                problem_lat, problem_lng, problem_address, problem_area, problem_division, segment_rural_urban,
                current_status, assigned_office_id, routing_reason,
                registered_at, official_sla_hours, official_deadline_at,
                predicted_resolution_hours, predicted_resolution_at, estimate_basis,
                deadline_violation_prob, risk_category, needs_manual_verification
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, 'Consumer Web Portal', ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?,
                ?, ?, ?
            )
        """, (
            ticket_id, c_row["id"],
            (data.get("consumer_account_id") or c_row["consumer_account_id"]).strip(),
            c_row["name"],
            (data.get("consumer_mobile") or c_row["mobile"]).strip(),
            (data.get("consumer_email") or c_row["email"]).strip(),
            consumer_category, description, user_selected_category, final_cat,
            est_res["priority"], 1 if cls_res["is_safety_critical"] else 0, json.dumps(cls_res["safety_hazards"]),
            curr_lat, curr_lng, curr_addr, is_different_location,
            prob_lat, prob_lng, problem_address, problem_area, problem_division, segment_rural_urban,
            initial_status, office_id, rt_res["routing_reason"],
            reg_iso, official_sla_hours, est_res["official_deadline_at"],
            est_res["estimated_hours"], est_res["predicted_resolution_at"], est_res["estimate_basis"],
            est_res["violation_probability"], est_res["risk_category"],
            1 if cls_res["needs_manual_verification"] else 0,
        ))
        comp_id = cur.lastrowid

        conn.execute("""
            INSERT INTO ai_predictions (
                complaint_id, predicted_category, confidence_score, top_probabilities_json,
                ambiguous_flag, explanation_text, model_label,
                recommended_office_id, routing_explanation,
                estimated_hours, estimate_basis, violation_probability, risk_level, risk_factors_json,
                created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            comp_id, cls_res["predicted_category"], cls_res["confidence_score"],
            json.dumps(cls_res["top_probabilities"]),
            1 if cls_res["ambiguous_flag"] else 0, cls_res["explanation_text"], cls_res["model_label"],
            office_id, rt_res["routing_reason"],
            est_res["estimated_hours"], est_res["estimate_basis"],
            est_res["violation_probability"], est_res["risk_category"],
            json.dumps(est_res["risk_factors"]),
            reg_iso,
        ))

        loc_note = (
            f"Reported for remote fault location: {problem_address} (Consumer at: {curr_addr or 'different location'})"
            if is_different_location else f"Problem location: {problem_address}"
        )
        conn.execute("""
            INSERT INTO complaint_history (
                complaint_id, status_from, status_to, actor_type, actor_name,
                action_title, remarks, attachment_path, attachment_name, created_at
            ) VALUES (?, NULL, 'Submitted', 'Consumer', ?, 'Complaint Submitted', ?, ?, ?, ?)
        """, (comp_id, c_row["name"], loc_note, stored_file, orig_file, reg_iso))

        ai_note = (
            f"Classified as '{final_cat}' ({cls_res['confidence_score']*100:.1f}% confidence). "
            + ("Sent for immediate Officer Verification." if cls_res["needs_manual_verification"] else "High-confidence classification.")
        )
        conn.execute("""
            INSERT INTO complaint_history (
                complaint_id, status_from, status_to, actor_type, actor_name, action_title, remarks, created_at
            ) VALUES (?, 'Submitted', 'AI Classified', 'System/AI', 'ECMS AI Triage Engine', 'AI Classification Completed', ?, ?)
        """, (comp_id, ai_note, reg_iso))

        if initial_status == "Assigned to Office" and rec_office:
            conn.execute("""
                INSERT INTO complaint_history (
                    complaint_id, status_from, status_to, actor_type, actor_name, action_title, remarks, created_at
                ) VALUES (?, 'AI Classified', 'Assigned to Office', 'System/AI', 'Intelligent Router', 'Auto-Routed to Resolving Office', ?, ?)
            """, (comp_id, f"Routed to {rec_office['name']} ({rt_res['routing_reason']})", reg_iso))

        # Notifications for Consumer & Division Officers
        conn.execute("""
            INSERT INTO notifications (recipient_type, recipient_id, complaint_id, title, message, severity, created_at)
            VALUES ('consumer', ?, ?, ?, ?, 'info', ?)
        """, (
            c_row["id"], comp_id,
            f"Complaint Registered: {ticket_id}",
            f"Assigned to {rec_office['name'] if rec_office else problem_division}. Official response deadline: {official_sla_hours}h.",
            reg_iso,
        ))

        if cls_res["is_safety_critical"]:
            conn.execute("""
                INSERT INTO notifications (recipient_type, division, complaint_id, title, message, severity, created_at)
                VALUES ('division', ?, ?, ?, ?, 'critical', ?)
            """, (
                problem_division, comp_id,
                f"CRITICAL SAFETY ESCALATION: {ticket_id}",
                f"Hazards detected: {', '.join(cls_res['safety_hazards'])} at {problem_address}. Immediate human review & crew dispatch required!",
                reg_iso,
            ))

        conn.commit()

        return jsonify({
            "message": "Complaint registered successfully.",
            "ticket_id": ticket_id,
            "final_category": final_cat,
            "priority": est_res["priority"],
            "is_safety_critical": cls_res["is_safety_critical"],
            "safety_hazards": cls_res["safety_hazards"],
            "current_status": initial_status,
            "assigned_office": rec_office,
            "routing_reason": rt_res["routing_reason"],
            "predicted_resolution_hours": est_res["estimated_hours"],
            "predicted_resolution_at": est_res["predicted_resolution_at"],
            "estimate_basis": est_res["estimate_basis"],
            "official_sla_hours": official_sla_hours,
            "official_deadline_at": est_res["official_deadline_at"],
            "risk_category": est_res["risk_category"],
        }), 201
    finally:
        conn.close()


@consumer_bp.route("/complaints", methods=["GET"])
@require_consumer
def list_my_complaints():
    cid = g.consumer["consumer_db_id"]
    conn = get_db()
    try:
        rows = conn.execute("""
            SELECT c.*, o.name AS assigned_office_name,
                   eo.name AS assigned_officer_name,
                   et.name AS assigned_technician_name
            FROM complaints c
            LEFT JOIN offices o ON o.id = c.assigned_office_id
            LEFT JOIN employees eo ON eo.id = c.assigned_officer_id
            LEFT JOIN employees et ON et.id = c.assigned_technician_id
            WHERE c.consumer_id = ?
            ORDER BY c.id DESC
        """, (cid,)).fetchall()
        return jsonify([dict(r) for r in rows])
    finally:
        conn.close()


@consumer_bp.route("/complaints/<ticket_id>", methods=["GET"])
@require_consumer
def get_my_complaint_detail(ticket_id: str):
    cid = g.consumer["consumer_db_id"]
    conn = get_db()
    try:
        row = conn.execute("""
            SELECT c.*,
                   o.name AS assigned_office_name, o.division AS office_division, o.subdivision AS office_subdivision,
                   eo.name AS assigned_officer_name, eo.phone AS assigned_officer_phone,
                   et.name AS assigned_technician_name, et.phone AS assigned_technician_phone
            FROM complaints c
            LEFT JOIN offices o ON o.id = c.assigned_office_id
            LEFT JOIN employees eo ON eo.id = c.assigned_officer_id
            LEFT JOIN employees et ON et.id = c.assigned_technician_id
            WHERE UPPER(c.ticket_id) = ? AND c.consumer_id = ?
        """, (ticket_id.strip().upper(), cid)).fetchone()

        if not row:
            return jsonify({"error": "Complaint not found in your account."}), 404

        comp = dict(row)
        comp["safety_hazards"] = json.loads(comp.get("safety_hazards_json") or "[]")

        history = [
            dict(h) for h in conn.execute("""
                SELECT id, status_from, status_to, actor_type, actor_name, action_title,
                       remarks, attachment_path, attachment_name, created_at
                FROM complaint_history
                WHERE complaint_id = ? AND is_internal = 0
                ORDER BY id ASC
            """, (comp["id"],)).fetchall()
        ]

        stages = [
            "Submitted",
            "AI Classified",
            "Assigned to Office",
            "Under Investigation",
            "Technician Assigned",
            "Resolved",
        ]

        return jsonify({
            "complaint": comp,
            "stages": stages,
            "history": history,
        })
    finally:
        conn.close()


@consumer_bp.route("/complaints/<ticket_id>/followup", methods=["POST"])
@require_consumer
def add_consumer_followup(ticket_id: str):
    cid = g.consumer["consumer_db_id"]
    if request.content_type and "multipart/form-data" in request.content_type:
        remarks = (request.form.get("remarks") or "").strip()
        upload_file = request.files.get("attachment")
    else:
        data = request.get_json(force=True) or {}
        remarks = (data.get("remarks") or "").strip()
        upload_file = None

    stored_file, orig_file = _save_upload(upload_file)
    if not remarks and not stored_file:
        return jsonify({"error": "Please provide follow-up notes or an image/document attachment."}), 400

    conn = get_db()
    try:
        comp = conn.execute(
            "SELECT * FROM complaints WHERE UPPER(ticket_id) = ? AND consumer_id = ?",
            (ticket_id.strip().upper(), cid),
        ).fetchone()
        if not comp:
            return jsonify({"error": "Complaint not found in your account."}), 404

        now_iso = datetime.now().isoformat(timespec="seconds")
        conn.execute("""
            INSERT INTO complaint_history (
                complaint_id, status_from, status_to, actor_type, actor_name,
                action_title, remarks, attachment_path, attachment_name, created_at
            ) VALUES (?, ?, ?, 'Consumer', ?, 'Additional Information Submitted by Consumer', ?, ?, ?, ?)
        """, (
            comp["id"], comp["current_status"], comp["current_status"],
            g.consumer["name"],
            remarks or f"Uploaded supporting file: {orig_file}",
            stored_file, orig_file, now_iso,
        ))

        conn.execute("""
            INSERT INTO notifications (recipient_type, division, complaint_id, title, message, severity, created_at)
            VALUES ('division', ?, ?, ?, ?, 'info', ?)
        """, (
            comp["problem_division"], comp["id"],
            f"Consumer Update on {comp['ticket_id']}",
            f"{g.consumer['name']} added supplementary details/attachment.",
            now_iso,
        ))
        conn.commit()
        return jsonify({"message": "Follow-up information recorded.", "attachment_name": orig_file})
    finally:
        conn.close()


@consumer_bp.route("/notifications/read", methods=["POST"])
@require_consumer
def mark_notifications_read():
    cid = g.consumer["consumer_db_id"]
    conn = get_db()
    try:
        conn.execute(
            "UPDATE notifications SET is_read = 1 WHERE recipient_type = 'consumer' AND recipient_id = ?",
            (cid,),
        )
        conn.commit()
        return jsonify({"status": "ok"})
    finally:
        conn.close()
