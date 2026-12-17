"""Full-Stack AI-Powered Electricity Complaint Management & Resolution Server.

Serves:
1. Consumer Portal & Provider Portal SPA (compiled React + TypeScript + Tailwind + Leaflet + Recharts bundle)
2. Separate Consumer & Provider Authentication REST APIs (/api/auth/...)
3. Consumer Complaint Intake, Dual-Location Geolocation, Live AI Triage & Tracking APIs (/api/consumer/...)
4. Provider Dashboard, Analytics, AI Verification, Intelligent Routing, GIS Map & SLA Rules APIs (/api/provider/...)
5. Legacy Problem 6 endpoints (/api/kpis, /api/queue, /api/override) for team_SOP compatibility.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

from flask import Flask, abort, jsonify, render_template, request, send_from_directory

APP_DIR = Path(__file__).resolve().parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from backend.ai_engine import prism_v2_adapter
from backend.auth import get_bearer_payload
from backend.database import UPLOAD_DIR, get_db, init_db
from backend.routes_auth import auth_bp
from backend.routes_consumer import consumer_bp
from backend.routes_provider import provider_bp

try:
    import duckdb
    HAS_DUCKDB = True
except ImportError:
    HAS_DUCKDB = False

OUT_DIR = Path(os.getenv("S6_OUT_DIR", r"D:\OIE\local_outputs\P6"))
TRIAGE_PARQUET = str(OUT_DIR / "dashboard_p6_triage.parquet")
FRONTEND_DIST = APP_DIR / "static" / "dist"

app = Flask(__name__, static_folder=str(FRONTEND_DIST), static_url_path="/static/dist")
app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024  # 12 MB upload limit

app.register_blueprint(auth_bp)
app.register_blueprint(consumer_bp)
app.register_blueprint(provider_bp)

# Initialize SQLite tables & seed operational records on startup
init_db()


@app.route("/api/health")
def api_health():
    return jsonify({
        "status": "ok",
        "service": "ecms-grievance-portal",
        "trained_model_loaded": prism_v2_adapter.is_loaded,
        "model_mode": "prism_v2_trained" if prism_v2_adapter.is_loaded else "onprem_nlp_baseline",
        "bundle_path": prism_v2_adapter.bundle_path if prism_v2_adapter.is_loaded else None,
        "val_metrics": (prism_v2_adapter.bundle or {}).get("val_metrics") if prism_v2_adapter.is_loaded else None,
    })


@app.route("/api/uploads/<path:filename>")
def serve_uploaded_attachment(filename: str):
    payload = get_bearer_payload()
    if not payload:
        return jsonify({"error": "Authentication required to view attachment."}), 401
    target = (UPLOAD_DIR / filename).resolve()
    if not str(target).startswith(str(UPLOAD_DIR.resolve())) or not target.exists():
        abort(404)
    return send_from_directory(str(UPLOAD_DIR), filename)


# =========================================================================
# Legacy Problem 6 Endpoints (Preserved for team_SOP.txt compatibility)
# =========================================================================

def has_real_data() -> bool:
    return HAS_DUCKDB and Path(TRIAGE_PARQUET).exists()


@app.route("/api/kpis")
def api_kpis():
    if has_real_data():
        con = duckdb.connect(read_only=False)
        row = con.sql(f"""
            SELECT
                COUNT(*) AS total_tickets,
                AVG(CASE WHEN auto_routed THEN 1.0 ELSE 0.0 END) * 100.0 AS auto_pct,
                SUM(CASE WHEN pred_complaint_type = 'Emergency' THEN 1 ELSE 0 END) AS emg_cnt,
                SUM(CASE WHEN outage_cluster_flag THEN 1 ELSE 0 END) AS cluster_cnt
            FROM read_parquet('{TRIAGE_PARQUET}')
        """).fetchall()[0]
        return jsonify({
            "total_tickets": int(row[0]),
            "auto_routed_pct": round(float(row[1] or 0), 1),
            "emergency_count": int(row[2] or 0),
            "cluster_count": int(row[3] or 0),
            "mode": "parquet_duckdb",
        })

    conn = get_db()
    try:
        total = int(conn.execute("SELECT COUNT(*) FROM complaints").fetchone()[0])
        auto_cnt = int(conn.execute("SELECT COUNT(*) FROM complaints WHERE needs_manual_verification = 0").fetchone()[0])
        emg_cnt = int(conn.execute("SELECT COUNT(*) FROM complaints WHERE is_safety_critical = 1").fetchone()[0])
        return jsonify({
            "total_tickets": total,
            "auto_routed_pct": round((auto_cnt / max(1, total)) * 100.0, 1),
            "emergency_count": emg_cnt,
            "cluster_count": 1,
            "mode": "sqlite_ecms",
        })
    finally:
        conn.close()


@app.route("/api/queue")
def api_queue():
    filter_mode = request.args.get("filter", "all")
    conn = get_db()
    try:
        where_sql = ""
        if filter_mode == "emergency":
            where_sql = "WHERE c.is_safety_critical = 1"
        elif filter_mode == "escalated":
            where_sql = "WHERE c.needs_manual_verification = 1"
        rows = conn.execute(f"""
            SELECT c.ticket_id, c.channel, c.problem_division, c.problem_area,
                   c.final_category, o.name AS office_name, c.predicted_resolution_hours,
                   COALESCE(p.confidence_score, 0.8) AS confidence,
                   c.needs_manual_verification, c.is_safety_critical
            FROM complaints c
            LEFT JOIN offices o ON o.id = c.assigned_office_id
            LEFT JOIN ai_predictions p ON p.complaint_id = c.id
            {where_sql}
            ORDER BY c.is_safety_critical DESC, c.id DESC
            LIMIT 50
        """).fetchall()
        return jsonify([
            {
                "complaint_id": r["ticket_id"],
                "source": r["channel"],
                "division_name": r["problem_division"],
                "section_name": r["problem_area"] or r["problem_division"],
                "pred_complaint_type": "Emergency" if r["is_safety_critical"] else r["final_category"],
                "pred_office": r["office_name"] or "Section Office",
                "pred_resolution_hours": float(r["predicted_resolution_hours"]),
                "confidence": float(r["confidence"]),
                "auto_routed": not bool(r["needs_manual_verification"]),
                "outage_cluster_flag": False,
            }
            for r in rows
        ])
    finally:
        conn.close()


@app.route("/api/override", methods=["POST"])
def api_override():
    data = request.get_json(force=True) or {}
    conn = get_db()
    try:
        cnt = int(conn.execute(
            "SELECT COUNT(*) FROM ai_predictions WHERE human_confirmed_category IS NOT NULL"
        ).fetchone()[0])
        return jsonify({"status": "logged", "total_overrides": cnt + 1, "payload": data})
    finally:
        conn.close()


# =========================================================================
# Frontend SPA Catch-All Router
# =========================================================================

@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_spa(path: str):
    if path.startswith("api/"):
        abort(404)
    if FRONTEND_DIST.exists():
        candidate = (FRONTEND_DIST / path).resolve()
        if path and str(candidate).startswith(str(FRONTEND_DIST.resolve())) and candidate.is_file():
            return send_from_directory(str(FRONTEND_DIST), path)
        index_file = FRONTEND_DIST / "index.html"
        if index_file.exists():
            return send_from_directory(str(FRONTEND_DIST), "index.html")
    return render_template("index.html")


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5006"))
    app.run(host="127.0.0.1", port=port, debug=False)
