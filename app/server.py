"""Flask RBAC Officer Triage Portal for Problem 6: Consumer Grievance Intelligence."""

import os
from pathlib import Path
import duckdb
from flask import Flask, jsonify, render_template, request

OUT_DIR = Path(os.getenv("S6_OUT_DIR", r"D:\OIE\local_outputs\P6"))
TRIAGE_PARQUET = str(OUT_DIR / "dashboard_p6_triage.parquet")

app = Flask(__name__)
OVERRIDE_LOG: list[dict] = []


def has_real_data() -> bool:
    return Path(TRIAGE_PARQUET).exists()


def get_con() -> duckdb.DuckDBPyConnection:
    return duckdb.connect(read_only=False)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/api/kpis")
def api_kpis():
    if not has_real_data():
        return jsonify({
            "total_tickets": 122466,
            "auto_routed_pct": 23.8,
            "emergency_count": 312,
            "cluster_count": 1840,
            "complaint_mf1": 0.4206,
            "office_mf1": 0.7021,
            "prism_acc": 95.4,
            "mode": "synthetic_mock",
        })

    con = get_con()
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
        "complaint_mf1": 0.4206,
        "office_mf1": 0.7021,
        "prism_acc": 95.4,
    })


@app.route("/api/queue")
def api_queue():
    filter_mode = request.args.get("filter", "all")
    if not has_real_data():
        sample = [
            {"complaint_id": f"MOCK_C{1000+i}", "source": "1912 Call", "division_name": "DIV_01", "section_name": "SEC_04",
             "pred_complaint_type": "Emergency" if i == 1 else ("No Power Supply-Area" if i % 2 == 0 else "Billing Matters"),
             "pred_office": "Billing Group" if i % 3 == 0 else "Section Office",
             "pred_resolution_hours": 2.5 if i == 1 else 14.0 + i,
             "confidence": 0.91 if i > 3 else 0.62, "auto_routed": i > 3, "outage_cluster_flag": i % 2 == 0}
            for i in range(1, 16)
        ]
        if filter_mode == "emergency":
            sample = [s for s in sample if s["pred_complaint_type"] == "Emergency"]
        elif filter_mode == "escalated":
            sample = [s for s in sample if not s["auto_routed"]]
        return jsonify(sample)

    where_sql = ""
    if filter_mode == "emergency":
        where_sql = "WHERE pred_complaint_type = 'Emergency'"
    elif filter_mode == "escalated":
        where_sql = "WHERE NOT auto_routed"
    elif filter_mode == "clusters":
        where_sql = "WHERE outage_cluster_flag"

    con = get_con()
    rows = con.sql(f"""
        SELECT complaint_id, source, division_name, section_name, pred_complaint_type,
               pred_office, pred_resolution_hours, confidence, auto_routed, outage_cluster_flag
        FROM read_parquet('{TRIAGE_PARQUET}')
        {where_sql}
        ORDER BY (pred_complaint_type = 'Emergency') DESC, confidence ASC
        LIMIT 50
    """).fetchall()
    return jsonify([
        {
            "complaint_id": r[0], "source": r[1], "division_name": r[2], "section_name": r[3],
            "pred_complaint_type": r[4], "pred_office": r[5], "pred_resolution_hours": float(r[6]),
            "confidence": float(r[7]), "auto_routed": bool(r[8]), "outage_cluster_flag": bool(r[9]),
        }
        for r in rows
    ])


@app.route("/api/override", methods=["POST"])
def api_override():
    data = request.get_json(force=True)
    OVERRIDE_LOG.append(data)
    return jsonify({"status": "logged", "total_overrides": len(OVERRIDE_LOG)})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5006, debug=False)
