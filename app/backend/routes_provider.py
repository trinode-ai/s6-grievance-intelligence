"""Electricity Provider / Department Portal REST API: Analytics, Triage, AI Verification, Routing, SLA Rules & GIS Map."""

from __future__ import annotations

import json
import sqlite3
import uuid
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path

from flask import Blueprint, g, jsonify, request
from werkzeug.utils import secure_filename

from .ai_engine import (
    REGULATORY_CATEGORIES,
    classifier_singleton,
    estimator_singleton,
    haversine_km,
    router_singleton,
)
from .auth import require_employee
from .database import UPLOAD_DIR, get_db

provider_bp = Blueprint("provider_bp", __name__, url_prefix="/api/provider")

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


def _enrich_live_sla(comp: dict, now: datetime) -> dict:
    """Compute live SLA countdown, overdue flag, and real-time risk tier."""
    reg_dt = datetime.fromisoformat(comp["registered_at"])
    dead_dt = datetime.fromisoformat(comp["official_deadline_at"])
    is_resolved = comp["current_status"] == "Resolved"

    if is_resolved and comp.get("resolved_at"):
        res_dt = datetime.fromisoformat(comp["resolved_at"])
        actual_hrs = round((res_dt - reg_dt).total_seconds() / 3600.0, 2)
        met_sla = res_dt <= dead_dt
        remaining_hrs = round((dead_dt - res_dt).total_seconds() / 3600.0, 1)
        is_overdue = not met_sla
    else:
        actual_hrs = None
        met_sla = None
        remaining_hrs = round((dead_dt - now).total_seconds() / 3600.0, 1)
        is_overdue = remaining_hrs < 0

    # Dynamic risk promotion if ticket has become overdue or imminent (< 20% SLA window remaining)
    risk = comp["risk_category"]
    if not is_resolved:
        if comp["is_safety_critical"]:
            risk = "Critical / Safety Priority"
        elif is_overdue or remaining_hrs <= max(1.0, 0.15 * float(comp["official_sla_hours"])):
            risk = "High Risk"

    diff_hours = round(float(comp["official_sla_hours"]) - float(comp["predicted_resolution_hours"]), 1)

    return {
        **comp,
        "safety_hazards": json.loads(comp.get("safety_hazards_json") or "[]"),
        "remaining_hours_to_deadline": remaining_hrs,
        "is_overdue": is_overdue,
        "actual_resolution_hours": actual_hrs,
        "resolved_within_sla": met_sla,
        "live_risk_category": risk,
        "predicted_vs_deadline_diff_hours": diff_hours,
    }


@provider_bp.route("/metadata", methods=["GET"])
@require_employee()
def get_provider_metadata():
    conn = get_db()
    try:
        offices = [
            dict(r) for r in conn.execute("""
                SELECT o.*,
                       (SELECT COUNT(*) FROM complaints c
                        WHERE c.assigned_office_id = o.id AND c.current_status != 'Resolved') AS active_workload
                FROM offices o
                ORDER BY o.division, o.name
            """).fetchall()
        ]
        employees = [
            dict(r) for r in conn.execute("""
                SELECT e.id, e.employee_id, e.name, e.official_email, e.role, e.office_id, e.division, e.phone,
                       o.name AS office_name
                FROM employees e
                LEFT JOIN offices o ON o.id = e.office_id
                ORDER BY e.role, e.name
            """).fetchall()
        ]
        rules = [
            dict(r) for r in conn.execute("SELECT * FROM response_time_rules ORDER BY id").fetchall()
        ]
        return jsonify({
            "categories": REGULATORY_CATEGORIES,
            "consumer_categories": [
                "Domestic",
                "Commercial",
                "Industrial",
                "Agricultural",
                "Institutional / Essential Services",
            ],
            "statuses": [
                "Submitted",
                "AI Classified",
                "Assigned to Office",
                "Under Investigation",
                "Technician Assigned",
                "Resolved",
                "Reopened",
            ],
            "priorities": ["Low", "Medium", "High", "Critical / Safety"],
            "risk_levels": ["Low Risk", "Medium Risk", "High Risk", "Critical / Safety Priority"],
            "divisions": ["Bhubaneswar Central", "Cuttack City", "Khordha Rural", "Puri Coastal"],
            "offices": offices,
            "employees": employees,
            "rules": rules,
        })
    finally:
        conn.close()


@provider_bp.route("/dashboard", methods=["GET"])
@require_employee()
def provider_dashboard():
    division_filter = (request.args.get("division") or "").strip()
    emp = g.employee
    now = datetime.now()

    conn = get_db()
    try:
        where_clauses = []
        params: list = []
        if division_filter and division_filter != "ALL":
            where_clauses.append("c.problem_division = ?")
            params.append(division_filter)
        if emp["role"] == "technician" and request.args.get("scope") == "assigned":
            where_clauses.append("c.assigned_technician_id = ?")
            params.append(emp["employee_db_id"])

        where_sql = ("WHERE " + " AND ".join(where_clauses)) if where_clauses else ""

        rows = conn.execute(f"""
            SELECT c.*, o.name AS assigned_office_name,
                   p.confidence_score, p.predicted_category AS ai_predicted_category,
                   p.human_confirmed_category
            FROM complaints c
            LEFT JOIN offices o ON o.id = c.assigned_office_id
            LEFT JOIN ai_predictions p ON p.complaint_id = c.id
            {where_sql}
            ORDER BY c.id DESC
        """, params).fetchall()

        enriched = [_enrich_live_sla(dict(r), now) for r in rows]

        total = len(enriched)
        new_cnt = sum(1 for c in enriched if c["current_status"] in ("Submitted", "AI Classified"))
        pending_cnt = sum(1 for c in enriched if c["current_status"] in ("Submitted", "AI Classified", "Assigned to Office"))
        investigating_cnt = sum(1 for c in enriched if c["current_status"] in ("Under Investigation", "Technician Assigned", "Reopened"))
        resolved_cnt = sum(1 for c in enriched if c["current_status"] == "Resolved")
        overdue_cnt = sum(1 for c in enriched if c["current_status"] != "Resolved" and c["is_overdue"])
        high_prio_cnt = sum(1 for c in enriched if c["current_status"] != "Resolved" and c["priority"] in ("High", "Critical / Safety"))
        safety_cnt = sum(1 for c in enriched if c["current_status"] != "Resolved" and c["is_safety_critical"])
        at_risk_cnt = sum(
            1 for c in enriched
            if c["current_status"] != "Resolved" and c["live_risk_category"] in ("High Risk", "Critical / Safety Priority")
        )
        needs_verif_cnt = sum(
            1 for c in enriched
            if c["needs_manual_verification"] and not c.get("human_confirmed_category")
        )

        # Charts computed strictly from real database records
        cat_counts: dict[str, int] = defaultdict(int)
        div_counts: dict[str, int] = defaultdict(int)
        for c in enriched:
            cat_counts[c["final_category"]] += 1
            div_counts[c["problem_division"]] += 1

        by_category = [{"category": cat, "count": cat_counts[cat]} for cat in REGULATORY_CATEGORIES]
        by_division = [{"division": div, "count": cnt} for div, cnt in sorted(div_counts.items(), key=lambda x: -x[1])]

        # Daily (last 7 days), Weekly (last 4 weeks), Monthly (last 6 months) trends from real timestamps
        daily_buckets: dict[str, dict] = {}
        for d_back in range(6, -1, -1):
            day_key = (now - timedelta(days=d_back)).strftime("%Y-%m-%d")
            daily_buckets[day_key] = {"label": (now - timedelta(days=d_back)).strftime("%d %b"), "received": 0, "resolved": 0}

        weekly_buckets: dict[int, dict] = {
            w: {"label": f"W-{w}" if w > 0 else "This Week", "received": 0, "resolved": 0}
            for w in range(3, -1, -1)
        }

        monthly_buckets: dict[str, dict] = {}
        for m_back in range(5, -1, -1):
            approx_dt = now - timedelta(days=m_back * 30)
            m_key = approx_dt.strftime("%Y-%m")
            monthly_buckets[m_key] = {"label": approx_dt.strftime("%b %Y"), "received": 0, "resolved": 0}

        for c in enriched:
            r_dt = datetime.fromisoformat(c["registered_at"])
            d_k = r_dt.strftime("%Y-%m-%d")
            if d_k in daily_buckets:
                daily_buckets[d_k]["received"] += 1
            w_idx = int((now - r_dt).total_seconds() // (7 * 86400))
            if w_idx in weekly_buckets:
                weekly_buckets[w_idx]["received"] += 1
            m_k = r_dt.strftime("%Y-%m")
            if m_k in monthly_buckets:
                monthly_buckets[m_k]["received"] += 1

            if c["current_status"] == "Resolved" and c.get("resolved_at"):
                res_dt = datetime.fromisoformat(c["resolved_at"])
                rd_k = res_dt.strftime("%Y-%m-%d")
                if rd_k in daily_buckets:
                    daily_buckets[rd_k]["resolved"] += 1
                rw_idx = int((now - res_dt).total_seconds() // (7 * 86400))
                if rw_idx in weekly_buckets:
                    weekly_buckets[rw_idx]["resolved"] += 1
                rm_k = res_dt.strftime("%Y-%m")
                if rm_k in monthly_buckets:
                    monthly_buckets[rm_k]["resolved"] += 1

        # Resolution performance strictly from actual resolved records
        resolved_tickets = [c for c in enriched if c["current_status"] == "Resolved" and c["actual_resolution_hours"] is not None]
        if resolved_tickets:
            avg_res_hours = round(sum(c["actual_resolution_hours"] for c in resolved_tickets) / len(resolved_tickets), 2)
            within_sla_cnt = sum(1 for c in resolved_tickets if c["resolved_within_sla"])
            sla_compliance_pct = round((within_sla_cnt / len(resolved_tickets)) * 100.0, 1)
        else:
            avg_res_hours = None
            sla_compliance_pct = None

        # Active Alerts Feed
        alerts = []
        for c in enriched:
            if c["current_status"] == "Resolved":
                continue
            if c["is_safety_critical"]:
                alerts.append({
                    "type": "safety",
                    "severity": "critical",
                    "ticket_id": c["ticket_id"],
                    "title": f"SAFETY ESCALATION · {c['ticket_id']}",
                    "detail": f"{', '.join(c['safety_hazards']) or c['final_category']} at {c['problem_address']}",
                    "division": c["problem_division"],
                })
            elif c["is_overdue"]:
                alerts.append({
                    "type": "overdue",
                    "severity": "high",
                    "ticket_id": c["ticket_id"],
                    "title": f"OVERDUE SLA · {c['ticket_id']}",
                    "detail": f"Exceeded official deadline by {abs(c['remaining_hours_to_deadline']):.1f}h ({c['final_category']})",
                    "division": c["problem_division"],
                })
            elif c["live_risk_category"] == "High Risk":
                alerts.append({
                    "type": "at_risk",
                    "severity": "warning",
                    "ticket_id": c["ticket_id"],
                    "title": f"DEADLINE RISK · {c['ticket_id']}",
                    "detail": f"{c['remaining_hours_to_deadline']:.1f}h left vs {c['predicted_resolution_hours']:.1f}h est. ({c['assigned_office_name']})",
                    "division": c["problem_division"],
                })

        return jsonify({
            "stats": {
                "total_complaints": total,
                "new_complaints": new_cnt,
                "pending_complaints": pending_cnt,
                "under_investigation": investigating_cnt,
                "resolved_complaints": resolved_cnt,
                "overdue_complaints": overdue_cnt,
                "high_priority_complaints": high_prio_cnt,
                "safety_critical_complaints": safety_cnt,
                "at_risk_complaints": at_risk_cnt,
                "needs_verification_count": needs_verif_cnt,
            },
            "performance": {
                "avg_resolution_hours": avg_res_hours,
                "sla_compliance_pct": sla_compliance_pct,
                "resolved_sample_count": len(resolved_tickets),
            },
            "charts": {
                "by_category": by_category,
                "by_division": by_division,
                "trends": {
                    "daily": list(daily_buckets.values()),
                    "weekly": list(weekly_buckets.values()),
                    "monthly": list(monthly_buckets.values()),
                },
            },
            "alerts": alerts[:15],
        })
    finally:
        conn.close()


@provider_bp.route("/complaints", methods=["GET"])
@require_employee()
def list_provider_complaints():
    q = (request.args.get("q") or "").strip().lower()
    category = (request.args.get("category") or "").strip()
    division = (request.args.get("division") or "").strip()
    consumer_cat = (request.args.get("consumer_category") or "").strip()
    priority = (request.args.get("priority") or "").strip()
    status = (request.args.get("status") or "").strip()
    risk = (request.args.get("risk") or "").strip()
    date_from = (request.args.get("date_from") or "").strip()
    date_to = (request.args.get("date_to") or "").strip()
    needs_verif = (request.args.get("needs_verification") or "").strip().lower() in ("1", "true")
    only_mine = (request.args.get("only_mine") or "").strip().lower() in ("1", "true")

    emp = g.employee
    now = datetime.now()
    conn = get_db()
    try:
        clauses = []
        params: list = []

        if category and category != "ALL":
            clauses.append("c.final_category = ?")
            params.append(category)
        if division and division != "ALL":
            clauses.append("c.problem_division = ?")
            params.append(division)
        if consumer_cat and consumer_cat != "ALL":
            clauses.append("c.consumer_category = ?")
            params.append(consumer_cat)
        if priority and priority != "ALL":
            clauses.append("c.priority = ?")
            params.append(priority)
        if status and status != "ALL":
            clauses.append("c.current_status = ?")
            params.append(status)
        if date_from:
            clauses.append("date(c.registered_at) >= date(?)")
            params.append(date_from)
        if date_to:
            clauses.append("date(c.registered_at) <= date(?)")
            params.append(date_to)
        if needs_verif:
            clauses.append("c.needs_manual_verification = 1 AND (p.human_confirmed_category IS NULL OR p.human_confirmed_category = '')")
        if only_mine or (emp["role"] == "technician" and request.args.get("scope") == "assigned"):
            clauses.append("(c.assigned_technician_id = ? OR c.assigned_officer_id = ?)")
            params.extend([emp["employee_db_id"], emp["employee_db_id"]])

        where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""

        rows = conn.execute(f"""
            SELECT c.*,
                   o.name AS assigned_office_name,
                   eo.name AS assigned_officer_name,
                   et.name AS assigned_technician_name,
                   p.predicted_category AS ai_predicted_category,
                   p.confidence_score AS ai_confidence,
                   p.ambiguous_flag AS ai_ambiguous,
                   p.human_confirmed_category
            FROM complaints c
            LEFT JOIN offices o ON o.id = c.assigned_office_id
            LEFT JOIN employees eo ON eo.id = c.assigned_officer_id
            LEFT JOIN employees et ON et.id = c.assigned_technician_id
            LEFT JOIN ai_predictions p ON p.complaint_id = c.id
            {where_sql}
            ORDER BY
                (c.current_status != 'Resolved' AND c.is_safety_critical = 1) DESC,
                c.id DESC
        """, params).fetchall()

        results = []
        for r in rows:
            item = _enrich_live_sla(dict(r), now)
            if risk and risk != "ALL":
                if risk == "OVERDUE" and not item["is_overdue"]:
                    continue
                elif risk != "OVERDUE" and item["live_risk_category"] != risk:
                    continue
            if q:
                haystack = " ".join([
                    str(item.get("ticket_id") or ""),
                    str(item.get("consumer_account_id") or ""),
                    str(item.get("consumer_name") or ""),
                    str(item.get("problem_address") or ""),
                    str(item.get("problem_area") or ""),
                    str(item.get("description") or ""),
                    str(item.get("final_category") or ""),
                ]).lower()
                if q not in haystack:
                    continue
            results.append(item)

        return jsonify(results)
    finally:
        conn.close()


@provider_bp.route("/complaints/<ticket_id>", methods=["GET"])
@require_employee()
def get_provider_complaint_detail(ticket_id: str):
    now = datetime.now()
    conn = get_db()
    try:
        row = conn.execute("""
            SELECT c.*,
                   o.name AS assigned_office_name, o.office_type AS assigned_office_type,
                   o.division AS office_division, o.subdivision AS office_subdivision,
                   o.technician_count AS office_technician_count,
                   eo.name AS assigned_officer_name, eo.employee_id AS assigned_officer_code,
                   et.name AS assigned_technician_name, et.employee_id AS assigned_technician_code
            FROM complaints c
            LEFT JOIN offices o ON o.id = c.assigned_office_id
            LEFT JOIN employees eo ON eo.id = c.assigned_officer_id
            LEFT JOIN employees et ON et.id = c.assigned_technician_id
            WHERE UPPER(c.ticket_id) = ?
        """, (ticket_id.strip().upper(),)).fetchone()
        if not row:
            return jsonify({"error": "Complaint not found."}), 404

        comp = _enrich_live_sla(dict(row), now)

        ai_row = conn.execute("""
            SELECT p.*, e.name AS corrected_by_name, ro.name AS recommended_office_name
            FROM ai_predictions p
            LEFT JOIN employees e ON e.id = p.corrected_by_employee_id
            LEFT JOIN offices ro ON ro.id = p.recommended_office_id
            WHERE p.complaint_id = ?
        """, (comp["id"],)).fetchone()
        ai_pred = dict(ai_row) if ai_row else None
        if ai_pred:
            ai_pred["top_probabilities"] = json.loads(ai_pred.get("top_probabilities_json") or "[]")
            ai_pred["risk_factors"] = json.loads(ai_pred.get("risk_factors_json") or "[]")

        history = [
            dict(h) for h in conn.execute("""
                SELECT * FROM complaint_history
                WHERE complaint_id = ?
                ORDER BY id ASC
            """, (comp["id"],)).fetchall()
        ]

        resolutions = [
            dict(rr) for rr in conn.execute("""
                SELECT * FROM resolution_records
                WHERE complaint_id = ?
                ORDER BY id DESC
            """, (comp["id"],)).fetchall()
        ]

        return jsonify({
            "complaint": comp,
            "ai_prediction": ai_pred,
            "history": history,
            "resolution_records": resolutions,
        })
    finally:
        conn.close()


@provider_bp.route("/complaints/<ticket_id>/verify-category", methods=["POST"])
@require_employee(("admin", "officer"))
def verify_or_override_category(ticket_id: str):
    data = request.get_json(force=True) or {}
    confirmed_cat = (data.get("confirmed_category") or "").strip()
    note = (data.get("correction_note") or "").strip()

    if confirmed_cat not in REGULATORY_CATEGORIES:
        return jsonify({"error": "Select one of the 9 valid regulatory complaint categories."}), 400

    emp = g.employee
    now = datetime.now()
    now_iso = now.isoformat(timespec="seconds")

    conn = get_db()
    try:
        comp = conn.execute("SELECT * FROM complaints WHERE UPPER(ticket_id) = ?", (ticket_id.strip().upper(),)).fetchone()
        if not comp:
            return jsonify({"error": "Complaint not found."}), 404

        ai_row = conn.execute("SELECT * FROM ai_predictions WHERE complaint_id = ?", (comp["id"],)).fetchone()
        orig_ai_cat = ai_row["predicted_category"] if ai_row else comp["final_category"]
        was_changed = confirmed_cat != orig_ai_cat

        # Record BOTH original AI prediction (preserved in predicted_category) and human_confirmed_category
        conn.execute("""
            UPDATE ai_predictions
            SET human_confirmed_category = ?, corrected_by_employee_id = ?, corrected_at = ?, correction_note = ?
            WHERE complaint_id = ?
        """, (confirmed_cat, emp["employee_db_id"], now_iso, note, comp["id"]))

        # Recalculate official SLA deadline & baseline resolution estimate for confirmed category
        rule_row = conn.execute(
            "SELECT * FROM response_time_rules WHERE category_name = ?",
            (confirmed_cat,),
        ).fetchone()
        is_rural = (comp["segment_rural_urban"] or "").lower() == "rural"
        new_sla_hrs = float(
            (rule_row["sla_hours_rural"] if is_rural else rule_row["sla_hours_urban"])
            if rule_row else comp["official_sla_hours"]
        )
        reg_dt = datetime.fromisoformat(comp["registered_at"])
        est_res = estimator_singleton.estimate(
            category=confirmed_cat,
            registered_at=reg_dt,
            official_sla_hours=new_sla_hrs,
            is_rural=is_rural,
            consumer_category=comp["consumer_category"],
            is_safety_critical=bool(comp["is_safety_critical"]),
            current_status=comp["current_status"],
            now=now,
        )

        # Recommend matching department if category changed and reroute requested
        reroute = bool(data.get("auto_reroute", False))
        new_office_id = comp["assigned_office_id"]
        new_routing_reason = comp["routing_reason"]
        if reroute:
            offices = [
                dict(r) for r in conn.execute("""
                    SELECT o.*,
                           (SELECT COUNT(*) FROM complaints c2
                            WHERE c2.assigned_office_id = o.id AND c2.current_status != 'Resolved') AS active_workload
                    FROM offices o
                """).fetchall()
            ]
            rt = router_singleton.route(
                category=confirmed_cat,
                problem_lat=comp["problem_lat"],
                problem_lng=comp["problem_lng"],
                problem_division=comp["problem_division"],
                consumer_category=comp["consumer_category"],
                is_safety_critical=bool(comp["is_safety_critical"]),
                offices=offices,
            )
            if rt["recommended_office"]:
                new_office_id = rt["recommended_office"]["id"]
                new_routing_reason = rt["routing_reason"]

        next_status = (
            "Assigned to Office"
            if comp["current_status"] in ("Submitted", "AI Classified")
            else comp["current_status"]
        )

        conn.execute("""
            UPDATE complaints
            SET final_category = ?,
                official_sla_hours = ?,
                official_deadline_at = ?,
                predicted_resolution_hours = ?,
                predicted_resolution_at = ?,
                deadline_violation_prob = ?,
                risk_category = ?,
                priority = ?,
                needs_manual_verification = 0,
                assigned_office_id = ?,
                routing_reason = ?,
                current_status = ?
            WHERE id = ?
        """, (
            confirmed_cat,
            new_sla_hrs,
            est_res["official_deadline_at"],
            est_res["estimated_hours"],
            est_res["predicted_resolution_at"],
            est_res["violation_probability"],
            est_res["risk_category"],
            est_res["priority"],
            new_office_id,
            new_routing_reason,
            next_status,
            comp["id"],
        ))

        action_title = (
            f"Officer Corrected AI Category ('{orig_ai_cat}' -> '{confirmed_cat}')"
            if was_changed else f"Officer Verified AI Category ('{confirmed_cat}')"
        )
        conn.execute("""
            INSERT INTO complaint_history (
                complaint_id, status_from, status_to, actor_type, actor_name,
                action_title, remarks, is_internal, created_at
            ) VALUES (?, ?, ?, 'Employee', ?, ?, ?, 0, ?)
        """, (
            comp["id"], comp["current_status"], next_status,
            f"{emp['name']} ({emp['employee_id']})",
            action_title,
            note or "Human verification recorded and added to on-prem feedback corpus.",
            now_iso,
        ))
        conn.commit()

        # Online learning feedback into NLP classifier
        classifier_singleton.add_verified_feedback(comp["description"], confirmed_cat)

        return jsonify({
            "message": action_title,
            "original_ai_category": orig_ai_cat,
            "human_confirmed_category": confirmed_cat,
            "was_overridden": was_changed,
        })
    finally:
        conn.close()


@provider_bp.route("/complaints/<ticket_id>/assign", methods=["POST"])
@require_employee(("admin", "officer"))
def assign_complaint(ticket_id: str):
    data = request.get_json(force=True) or {}
    office_id = data.get("office_id")
    officer_id = data.get("officer_id")
    technician_id = data.get("technician_id")
    note = (data.get("assignment_note") or "").strip()

    emp = g.employee
    now_iso = datetime.now().isoformat(timespec="seconds")

    conn = get_db()
    try:
        comp = conn.execute("SELECT * FROM complaints WHERE UPPER(ticket_id) = ?", (ticket_id.strip().upper(),)).fetchone()
        if not comp:
            return jsonify({"error": "Complaint not found."}), 404

        new_office_id = int(office_id) if office_id else comp["assigned_office_id"]
        new_officer_id = int(officer_id) if officer_id else (comp["assigned_officer_id"] or emp["employee_db_id"])
        new_tech_id = int(technician_id) if technician_id else comp["assigned_technician_id"]

        if technician_id:
            next_status = "Technician Assigned"
        elif comp["current_status"] in ("Submitted", "AI Classified"):
            next_status = "Assigned to Office"
        else:
            next_status = comp["current_status"]

        off_row = conn.execute("SELECT name FROM offices WHERE id = ?", (new_office_id,)).fetchone()
        tec_row = conn.execute("SELECT name FROM employees WHERE id = ?", (new_tech_id,)).fetchone() if new_tech_id else None

        conn.execute("""
            UPDATE complaints
            SET assigned_office_id = ?, assigned_officer_id = ?, assigned_technician_id = ?, current_status = ?
            WHERE id = ?
        """, (new_office_id, new_officer_id, new_tech_id, next_status, comp["id"]))

        conn.execute("""
            INSERT INTO complaint_assignments (
                complaint_id, office_id, officer_id, technician_id, assigned_by_name, assignment_note, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (comp["id"], new_office_id, new_officer_id, new_tech_id, emp["name"], note, now_iso))

        summary_parts = []
        if off_row:
            summary_parts.append(f"Office: {off_row['name']}")
        if tec_row:
            summary_parts.append(f"Field Technician: {tec_row['name']}")
        if note:
            summary_parts.append(f"Note: {note}")

        conn.execute("""
            INSERT INTO complaint_history (
                complaint_id, status_from, status_to, actor_type, actor_name,
                action_title, remarks, is_internal, created_at
            ) VALUES (?, ?, ?, 'Employee', ?, 'Assignment / Routing Updated', ?, 0, ?)
        """, (
            comp["id"], comp["current_status"], next_status,
            f"{emp['name']} ({emp['employee_id']})",
            " · ".join(summary_parts),
            now_iso,
        ))

        conn.execute("""
            INSERT INTO notifications (recipient_type, recipient_id, complaint_id, title, message, severity, created_at)
            VALUES ('consumer', ?, ?, ?, ?, 'info', ?)
        """, (
            comp["consumer_id"], comp["id"],
            f"Update on {comp['ticket_id']}: {next_status}",
            " · ".join(summary_parts),
            now_iso,
        ))
        conn.commit()
        return jsonify({"message": "Complaint assignment updated.", "current_status": next_status})
    finally:
        conn.close()


@provider_bp.route("/complaints/<ticket_id>/status", methods=["POST"])
@require_employee(("admin", "officer", "technician"))
def update_complaint_status(ticket_id: str):
    if request.content_type and "multipart/form-data" in request.content_type:
        form = request.form
        new_status = (form.get("status") or "").strip()
        remarks = (form.get("remarks") or "").strip()
        actions_taken = (form.get("actions_taken") or "").strip()
        resolution_summary = (form.get("resolution_summary") or "").strip()
        is_internal = 1 if str(form.get("is_internal")).lower() in ("1", "true") else 0
        upload_file = request.files.get("attachment")
    else:
        data = request.get_json(force=True) or {}
        new_status = (data.get("status") or "").strip()
        remarks = (data.get("remarks") or "").strip()
        actions_taken = (data.get("actions_taken") or "").strip()
        resolution_summary = (data.get("resolution_summary") or "").strip()
        is_internal = 1 if data.get("is_internal") else 0
        upload_file = None

    emp = g.employee
    now_iso = datetime.now().isoformat(timespec="seconds")
    stored_file, orig_file = _save_upload(upload_file)

    conn = get_db()
    try:
        comp = conn.execute("SELECT * FROM complaints WHERE UPPER(ticket_id) = ?", (ticket_id.strip().upper(),)).fetchone()
        if not comp:
            return jsonify({"error": "Complaint not found."}), 404

        target_status = new_status or comp["current_status"]
        valid_statuses = {
            "Submitted", "AI Classified", "Assigned to Office",
            "Under Investigation", "Technician Assigned", "Resolved", "Reopened",
        }
        if target_status not in valid_statuses:
            return jsonify({"error": "Invalid complaint status."}), 400

        if target_status == "Resolved" and not (resolution_summary or remarks):
            return jsonify({"error": "Please enter final resolution details before marking the complaint Resolved."}), 400

        resolved_at_val = now_iso if target_status == "Resolved" else (
            None if target_status == "Reopened" else comp["resolved_at"]
        )
        final_res_summary = resolution_summary or remarks if target_status == "Resolved" else comp["resolution_summary"]
        final_actions = actions_taken or comp["actions_taken"]

        conn.execute("""
            UPDATE complaints
            SET current_status = ?, resolved_at = ?, resolution_summary = ?, actions_taken = ?
            WHERE id = ?
        """, (target_status, resolved_at_val, final_res_summary, final_actions, comp["id"]))

        if target_status == "Resolved":
            conn.execute("""
                INSERT INTO resolution_records (
                    complaint_id, resolved_by_employee_id, resolved_by_name,
                    inspection_notes, actions_taken, resolution_summary, attachment_path, resolved_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                comp["id"], emp["employee_db_id"], emp["name"],
                remarks, actions_taken or "On-site fault rectification completed.",
                final_res_summary, stored_file, now_iso,
            ))

        action_title = (
            "Internal Department Remark Added" if (is_internal and target_status == comp["current_status"])
            else ("Complaint Marked Resolved" if target_status == "Resolved"
                  else ("Complaint Reopened" if target_status == "Reopened"
                        else f"Status Updated to '{target_status}'"))
        )

        detail_note = " | ".join(filter(None, [
            remarks,
            f"Actions Taken: {actions_taken}" if actions_taken else "",
            f"Resolution: {resolution_summary}" if resolution_summary else "",
        ]))

        conn.execute("""
            INSERT INTO complaint_history (
                complaint_id, status_from, status_to, actor_type, actor_name,
                action_title, remarks, is_internal, attachment_path, attachment_name, created_at
            ) VALUES (?, ?, ?, 'Employee', ?, ?, ?, ?, ?, ?, ?)
        """, (
            comp["id"], comp["current_status"], target_status,
            f"{emp['name']} ({emp['role'].title()})",
            action_title, detail_note, is_internal, stored_file, orig_file, now_iso,
        ))

        if not is_internal:
            conn.execute("""
                INSERT INTO notifications (recipient_type, recipient_id, complaint_id, title, message, severity, created_at)
                VALUES ('consumer', ?, ?, ?, ?, ?, ?)
            """, (
                comp["consumer_id"], comp["id"],
                f"{comp['ticket_id']} · {target_status}",
                detail_note or f"Your complaint status is now '{target_status}'.",
                "success" if target_status == "Resolved" else "info",
                now_iso,
            ))

        conn.commit()
        return jsonify({"message": action_title, "current_status": target_status})
    finally:
        conn.close()


@provider_bp.route("/complaints/<ticket_id>/safety-escalate", methods=["POST"])
@require_employee(("admin", "officer", "technician"))
def trigger_safety_escalation(ticket_id: str):
    data = request.get_json(force=True) or {}
    hazard_note = (data.get("hazard_note") or "Manual Life-Safety Escalation by Department Personnel").strip()
    emp = g.employee
    now_iso = datetime.now().isoformat(timespec="seconds")

    conn = get_db()
    try:
        comp = conn.execute("SELECT * FROM complaints WHERE UPPER(ticket_id) = ?", (ticket_id.strip().upper(),)).fetchone()
        if not comp:
            return jsonify({"error": "Complaint not found."}), 404

        hazards = json.loads(comp["safety_hazards_json"] or "[]")
        if hazard_note not in hazards:
            hazards.append(hazard_note)

        emg_office = conn.execute(
            "SELECT id, name FROM offices WHERE office_type = 'Emergency & Safety Response Team' LIMIT 1"
        ).fetchone()
        new_off_id = emg_office["id"] if emg_office else comp["assigned_office_id"]

        conn.execute("""
            UPDATE complaints
            SET is_safety_critical = 1,
                safety_hazards_json = ?,
                priority = 'Critical / Safety',
                risk_category = 'Critical / Safety Priority',
                assigned_office_id = ?
            WHERE id = ?
        """, (json.dumps(hazards), new_off_id, comp["id"]))

        conn.execute("""
            INSERT INTO complaint_history (
                complaint_id, status_from, status_to, actor_type, actor_name,
                action_title, remarks, is_internal, created_at
            ) VALUES (?, ?, ?, 'Employee', ?, 'CRITICAL SAFETY ESCALATION TRIGGERED', ?, 0, ?)
        """, (
            comp["id"], comp["current_status"], comp["current_status"],
            f"{emp['name']} ({emp['employee_id']})",
            f"{hazard_note} — Escalated to {emg_office['name'] if emg_office else 'Emergency Crew'}.",
            now_iso,
        ))

        conn.execute("""
            INSERT INTO notifications (recipient_type, division, complaint_id, title, message, severity, created_at)
            VALUES ('division', ?, ?, ?, ?, 'critical', ?)
        """, (
            comp["problem_division"], comp["id"],
            f"MANUAL SAFETY ESCALATION · {comp['ticket_id']}",
            f"{hazard_note} at {comp['problem_address']}",
            now_iso,
        ))
        conn.commit()
        return jsonify({"message": "Complaint escalated to Critical / Safety Priority."})
    finally:
        conn.close()


@provider_bp.route("/map", methods=["GET"])
@require_employee()
def get_geographical_map_data():
    """Return markers using ACTUAL COMPLAINT PROBLEM LOCATION + spatial recurring fault cluster detection."""
    category = (request.args.get("category") or "").strip()
    status = (request.args.get("status") or "").strip()
    division = (request.args.get("division") or "").strip()
    now = datetime.now()

    conn = get_db()
    try:
        clauses = []
        params: list = []
        if category and category != "ALL":
            clauses.append("c.final_category = ?")
            params.append(category)
        if status and status != "ALL":
            clauses.append("c.current_status = ?")
            params.append(status)
        if division and division != "ALL":
            clauses.append("c.problem_division = ?")
            params.append(division)

        where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        rows = conn.execute(f"""
            SELECT c.*, o.name AS assigned_office_name
            FROM complaints c
            LEFT JOIN offices o ON o.id = c.assigned_office_id
            {where_sql}
            ORDER BY c.id DESC
        """, params).fetchall()

        markers = []
        active_for_clustering = []

        for r in rows:
            item = _enrich_live_sla(dict(r), now)
            if item["current_status"] == "Resolved":
                color = "green"
            elif item["is_safety_critical"]:
                color = "red"
            elif item["live_risk_category"] == "High Risk" or item["is_overdue"]:
                color = "orange"
            else:
                color = "yellow"

            m = {
                "ticket_id": item["ticket_id"],
                "lat": float(item["problem_lat"]),
                "lng": float(item["problem_lng"]),
                "problem_address": item["problem_address"],
                "problem_area": item["problem_area"],
                "division": item["problem_division"],
                "is_different_from_consumer_loc": bool(item["is_different_location"]),
                "category": item["final_category"],
                "consumer_category": item["consumer_category"],
                "priority": item["priority"],
                "status": item["current_status"],
                "risk_category": item["live_risk_category"],
                "is_safety_critical": bool(item["is_safety_critical"]),
                "is_overdue": item["is_overdue"],
                "assigned_office_name": item["assigned_office_name"],
                "marker_color": color,
                "registered_at": item["registered_at"],
                "remaining_hours": item["remaining_hours_to_deadline"],
            }
            markers.append(m)
            if item["current_status"] != "Resolved":
                active_for_clustering.append(m)

        # Detect geographical clusters of >= 2 active electrical complaints within 1.8 km radius
        visited = set()
        clusters = []
        for i, m1 in enumerate(active_for_clustering):
            if i in visited:
                continue
            group = [m1]
            group_idx = {i}
            for j, m2 in enumerate(active_for_clustering):
                if j == i or j in visited:
                    continue
                if haversine_km(m1["lat"], m1["lng"], m2["lat"], m2["lng"]) <= 1.8:
                    group.append(m2)
                    group_idx.add(j)
            if len(group) >= 2:
                visited |= group_idx
                avg_lat = sum(g_m["lat"] for g_m in group) / len(group)
                avg_lng = sum(g_m["lng"] for g_m in group) / len(group)
                cat_freq: dict[str, int] = defaultdict(int)
                for g_m in group:
                    cat_freq[g_m["category"]] += 1
                dom_cat = max(cat_freq.items(), key=lambda x: x[1])[0]
                clusters.append({
                    "cluster_id": f"CLS-{len(clusters)+1}",
                    "center_lat": round(avg_lat, 5),
                    "center_lng": round(avg_lng, 5),
                    "radius_meters": 1100,
                    "complaint_count": len(group),
                    "dominant_category": dom_cat,
                    "area": group[0]["problem_area"] or group[0]["division"],
                    "division": group[0]["division"],
                    "has_safety_hazard": any(g_m["is_safety_critical"] for g_m in group),
                    "ticket_ids": [g_m["ticket_id"] for g_m in group],
                })

        return jsonify({
            "markers": markers,
            "clusters": clusters,
        })
    finally:
        conn.close()


@provider_bp.route("/rules/<int:rule_id>", methods=["PUT"])
@require_employee(("admin",))
def update_response_time_rule(rule_id: int):
    data = request.get_json(force=True) or {}
    try:
        urban_hrs = float(data.get("sla_hours_urban"))
        rural_hrs = float(data.get("sla_hours_rural"))
    except (TypeError, ValueError):
        return jsonify({"error": "SLA hours must be valid positive numbers."}), 400

    if urban_hrs <= 0 or rural_hrs <= 0:
        return jsonify({"error": "SLA hours must be greater than zero."}), 400

    dept = (data.get("default_department") or "").strip()
    ref = (data.get("regulatory_reference") or "").strip()
    now_iso = datetime.now().isoformat(timespec="seconds")

    conn = get_db()
    try:
        row = conn.execute("SELECT * FROM response_time_rules WHERE id = ?", (rule_id,)).fetchone()
        if not row:
            return jsonify({"error": "Rule not found."}), 404

        conn.execute("""
            UPDATE response_time_rules
            SET sla_hours_urban = ?, sla_hours_rural = ?,
                default_department = COALESCE(NULLIF(?, ''), default_department),
                regulatory_reference = COALESCE(NULLIF(?, ''), regulatory_reference),
                updated_at = ?
            WHERE id = ?
        """, (urban_hrs, rural_hrs, dept, ref, now_iso, rule_id))
        conn.commit()
        return jsonify({"message": f"Updated official SLA deadline for '{row['category_name']}'."})
    finally:
        conn.close()
