"""SQLite relational database schema, migrations, and operational seed data."""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path

from .ai_engine import (
    classifier_singleton,
    estimator_singleton,
    router_singleton,
)
from .auth import hash_password

APP_DIR = Path(__file__).resolve().parent.parent
INSTANCE_DIR = APP_DIR / "instance"
UPLOAD_DIR = INSTANCE_DIR / "uploads"
DB_PATH = INSTANCE_DIR / "electricity_cms.db"


def get_db() -> sqlite3.Connection:
    INSTANCE_DIR.mkdir(parents=True, exist_ok=True)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), timeout=20.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def dict_from_row(row: sqlite3.Row | None) -> dict | None:
    if row is None:
        return None
    return dict(row)


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS offices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    division TEXT NOT NULL,
    subdivision TEXT NOT NULL,
    office_type TEXT NOT NULL,
    jurisdiction_area TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    technician_count INTEGER NOT NULL DEFAULT 4
);

CREATE TABLE IF NOT EXISTS consumers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    consumer_account_id TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    mobile TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    default_consumer_category TEXT NOT NULL DEFAULT 'Domestic',
    default_address TEXT DEFAULT '',
    is_verified INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS employees (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    employee_id TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    official_email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'officer', 'technician')),
    office_id INTEGER REFERENCES offices(id),
    division TEXT NOT NULL,
    phone TEXT DEFAULT '',
    is_available INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS response_time_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_name TEXT UNIQUE NOT NULL,
    default_department TEXT NOT NULL,
    sla_hours_urban REAL NOT NULL,
    sla_hours_rural REAL NOT NULL,
    regulatory_reference TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id TEXT UNIQUE NOT NULL,
    consumer_id INTEGER NOT NULL REFERENCES consumers(id),
    consumer_account_id TEXT NOT NULL,
    consumer_name TEXT NOT NULL,
    consumer_mobile TEXT NOT NULL,
    consumer_email TEXT NOT NULL,
    consumer_category TEXT NOT NULL,
    channel TEXT NOT NULL DEFAULT 'Consumer Web Portal',
    description TEXT NOT NULL,
    user_selected_category TEXT,
    final_category TEXT NOT NULL,
    priority TEXT NOT NULL,
    is_safety_critical INTEGER NOT NULL DEFAULT 0,
    safety_hazards_json TEXT NOT NULL DEFAULT '[]',

    -- Dual location tracking: physical consumer location vs actual electricity fault location
    consumer_curr_lat REAL,
    consumer_curr_lng REAL,
    consumer_curr_address TEXT DEFAULT '',
    is_different_location INTEGER NOT NULL DEFAULT 0,
    problem_lat REAL NOT NULL,
    problem_lng REAL NOT NULL,
    problem_address TEXT NOT NULL,
    problem_area TEXT NOT NULL DEFAULT '',
    problem_division TEXT NOT NULL DEFAULT 'Bhubaneswar Central',
    segment_rural_urban TEXT NOT NULL DEFAULT 'Urban',

    current_status TEXT NOT NULL DEFAULT 'Submitted',
    assigned_office_id INTEGER REFERENCES offices(id),
    assigned_officer_id INTEGER REFERENCES employees(id),
    assigned_technician_id INTEGER REFERENCES employees(id),
    routing_reason TEXT DEFAULT '',

    registered_at TEXT NOT NULL,
    official_sla_hours REAL NOT NULL,
    official_deadline_at TEXT NOT NULL,
    predicted_resolution_hours REAL NOT NULL,
    predicted_resolution_at TEXT NOT NULL,
    estimate_basis TEXT NOT NULL,
    deadline_violation_prob REAL NOT NULL DEFAULT 0.0,
    risk_category TEXT NOT NULL DEFAULT 'Low Risk',
    needs_manual_verification INTEGER NOT NULL DEFAULT 0,

    resolved_at TEXT,
    resolution_summary TEXT DEFAULT '',
    actions_taken TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS ai_predictions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER UNIQUE NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    predicted_category TEXT NOT NULL,
    confidence_score REAL NOT NULL,
    top_probabilities_json TEXT NOT NULL,
    ambiguous_flag INTEGER NOT NULL DEFAULT 0,
    explanation_text TEXT NOT NULL,
    model_label TEXT NOT NULL,
    recommended_office_id INTEGER REFERENCES offices(id),
    routing_explanation TEXT NOT NULL,
    estimated_hours REAL NOT NULL,
    estimate_basis TEXT NOT NULL,
    violation_probability REAL NOT NULL,
    risk_level TEXT NOT NULL,
    risk_factors_json TEXT NOT NULL,
    human_confirmed_category TEXT,
    corrected_by_employee_id INTEGER REFERENCES employees(id),
    corrected_at TEXT,
    correction_note TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS complaint_assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    office_id INTEGER REFERENCES offices(id),
    officer_id INTEGER REFERENCES employees(id),
    technician_id INTEGER REFERENCES employees(id),
    assigned_by_name TEXT NOT NULL,
    assignment_note TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS complaint_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    status_from TEXT,
    status_to TEXT NOT NULL,
    actor_type TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    action_title TEXT NOT NULL,
    remarks TEXT DEFAULT '',
    is_internal INTEGER NOT NULL DEFAULT 0,
    attachment_path TEXT DEFAULT '',
    attachment_name TEXT DEFAULT '',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS resolution_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
    resolved_by_employee_id INTEGER REFERENCES employees(id),
    resolved_by_name TEXT NOT NULL,
    inspection_notes TEXT DEFAULT '',
    actions_taken TEXT NOT NULL,
    resolution_summary TEXT NOT NULL,
    attachment_path TEXT DEFAULT '',
    resolved_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    recipient_type TEXT NOT NULL CHECK(recipient_type IN ('consumer', 'employee', 'division')),
    recipient_id INTEGER,
    division TEXT DEFAULT '',
    complaint_id INTEGER REFERENCES complaints(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'info',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS otp_challenges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    identifier TEXT NOT NULL,
    purpose TEXT NOT NULL,
    otp_code TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
"""


def init_db() -> None:
    conn = get_db()
    try:
        conn.executescript(SCHEMA_SQL)
        conn.commit()
        _seed_if_empty(conn)
        _load_human_feedback_into_classifier(conn)
    finally:
        conn.close()


def _load_human_feedback_into_classifier(conn: sqlite3.Connection) -> None:
    rows = conn.execute("""
        SELECT c.description, p.human_confirmed_category
        FROM ai_predictions p
        JOIN complaints c ON c.id = p.complaint_id
        WHERE p.human_confirmed_category IS NOT NULL AND p.human_confirmed_category != ''
    """).fetchall()
    for r in rows:
        classifier_singleton.add_verified_feedback(r["description"], r["human_confirmed_category"])


def _seed_if_empty(conn: sqlite3.Connection) -> None:
    cnt = conn.execute("SELECT COUNT(*) FROM offices").fetchone()[0]
    if cnt > 0:
        return

    now = datetime.now()
    now_iso = now.isoformat(timespec="seconds")

    # 1. Seed Offices across 4 Service Divisions
    offices_seed = [
        ("OFF-BBSR-DIST", "Saheed Nagar Distribution & Fuse Call Section", "Bhubaneswar Central", "Saheed Nagar Sub-Div", "Distribution & Maintenance Team", "Saheed Nagar, Rasulgarh, Vani Vihar", 20.2906, 85.8453, 6),
        ("OFF-BBSR-MAINT", "Chandrasekharpur Electrical Maintenance Unit", "Bhubaneswar Central", "CS Pur Sub-Div", "Electrical Maintenance Team", "Patia, Chandrasekharpur, Jayadev Vihar", 20.3331, 85.8241, 5),
        ("OFF-BBSR-EMG", "Central Emergency & MRT Safety Response Unit", "Bhubaneswar Central", "Circle HQ Emergency", "Emergency & Safety Response Team", "Bhubaneswar Metro & High-Risk Feeders", 20.2961, 85.8245, 8),
        ("OFF-BBSR-BILL", "Bhubaneswar Central Revenue & Billing Office", "Bhubaneswar Central", "Commercial Wing", "Billing Department", "Bhubaneswar Circle", 20.2756, 85.8339, 4),
        ("OFF-BBSR-MTR", "Central Smart Metering & Testing Lab", "Bhubaneswar Central", "MRT Metering Wing", "Metering Department", "Bhubaneswar & Khordha", 20.2812, 85.8170, 5),
        ("OFF-BBSR-NEW", "New Service Connection & Load Sanction Cell", "Bhubaneswar Central", "Commercial Planning", "New Connection Department", "Bhubaneswar & Cuttack", 20.2790, 85.8410, 4),
        ("OFF-BBSR-REV", "Disconnection & Reconnection Squad Office", "Bhubaneswar Central", "Revenue Recovery", "Revenue & Connection Team", "Bhubaneswar Circle", 20.2680, 85.8390, 5),
        ("OFF-BBSR-GRID", "Mancheswar Grid & Load Dispatch Sub-Station", "Bhubaneswar Central", "33/11kV Grid Wing", "Grid & Load Dispatch Team", "Industrial Estate & Central Grid", 20.3052, 85.8548, 4),
        ("OFF-BBSR-GRV", "Bhubaneswar Section Grievance Redressal Cell", "Bhubaneswar Central", "Consumer Care", "Section Grievance Cell", "Bhubaneswar Central", 20.2875, 85.8295, 3),
        ("OFF-CTC-DIST", "Badambadi Distribution & Maintenance Section", "Cuttack City", "Badambadi Sub-Div", "Distribution & Maintenance Team", "Badambadi, CDA, Link Road", 20.4625, 85.8830, 6),
        ("OFF-CTC-MAINT", "CDA Electrical Line Maintenance Team", "Cuttack City", "CDA Sub-Div", "Electrical Maintenance Team", "CDA Sector 6-11, Buxi Bazar", 20.4780, 85.8560, 5),
        ("OFF-KHD-RUR", "Khordha Rural Feeder Distribution & Maintenance", "Khordha Rural", "Khordha Sub-Div", "Distribution & Maintenance Team", "Khordha, Jatni, Begunia Rural Feeders", 20.1824, 85.6161, 5),
        ("OFF-PUR-DIST", "Puri Coastal Distribution & Emergency Section", "Puri Coastal", "Puri Town Sub-Div", "Distribution & Maintenance Team", "Grand Road, Sea Beach, Balighai", 19.8135, 85.8312, 5),
    ]
    conn.executemany("""
        INSERT INTO offices (code, name, division, subdivision, office_type, jurisdiction_area, lat, lng, technician_count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, offices_seed)

    # 2. Seed Official Regulatory Response-Time Rules (OERC / Standard Utility SoP aligned, configurable)
    rules_seed = [
        ("Voltage-related problems", "Electrical Maintenance Team", 6.0, 12.0, "SoP Clause 3.2 — Local voltage fluctuation / tap adjustment", now_iso),
        ("Power interruption", "Distribution & Maintenance Team", 4.0, 8.0, "SoP Clause 2.1 — Fuse call / distribution supply restoration", now_iso),
        ("Load shedding", "Grid & Load Dispatch Team", 6.0, 12.0, "SoP Clause 2.4 — Unscheduled feeder curtailment verification", now_iso),
        ("Metering problems", "Metering Department", 48.0, 72.0, "SoP Clause 5.1 — Defective / burnt meter inspection & replacement", now_iso),
        ("Billing disputes", "Billing Department", 72.0, 96.0, "SoP Clause 6.1 — Billing error verification & ledger revision", now_iso),
        ("Disconnection", "Revenue & Connection Team", 24.0, 36.0, "SoP Clause 7.1 — Wrongful disconnection audit / requested disconnection", now_iso),
        ("Reconnection", "Revenue & Connection Team", 6.0, 12.0, "SoP Clause 7.3 — Supply reconnection post dues clearance", now_iso),
        ("New electricity connection", "New Connection Department", 168.0, 240.0, "SoP Clause 4.1 — Site inspection & new LT service release", now_iso),
        ("Other electricity-related complaints", "Section Grievance Cell", 48.0, 72.0, "SoP Clause 8.1 — Line shifting, tree trimming, ownership & misc.", now_iso),
    ]
    conn.executemany("""
        INSERT INTO response_time_rules (category_name, default_department, sla_hours_urban, sla_hours_rural, regulatory_reference, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
    """, rules_seed)

    # 3. Seed Employees (Admin, Complaint Officers, Field Technicians)
    employees_seed = [
        ("EMP-ADM-001", "Dr. Satyabrata Das", "admin@discom.gov.in", hash_password("Admin@123"), "admin", 1, "Bhubaneswar Central", "9437100001", 1, now_iso),
        ("EMP-OFF-101", "Trupti Ranjan Nayak", "officer.bbsr@discom.gov.in", hash_password("Officer@123"), "officer", 1, "Bhubaneswar Central", "9437100101", 1, now_iso),
        ("EMP-OFF-102", "Subhashree Mishra", "officer.ctc@discom.gov.in", hash_password("Officer@123"), "officer", 10, "Cuttack City", "9437100102", 1, now_iso),
        ("EMP-OFF-103", "Bikash Swain", "officer.khd@discom.gov.in", hash_password("Officer@123"), "officer", 12, "Khordha Rural", "9437100103", 1, now_iso),
        ("EMP-TEC-201", "Ramesh Behera (Sr. Lineman)", "tech.ramesh@discom.gov.in", hash_password("Tech@123"), "technician", 1, "Bhubaneswar Central", "9437200201", 1, now_iso),
        ("EMP-TEC-202", "Sunil Sahoo (MRT Technician)", "tech.sunil@discom.gov.in", hash_password("Tech@123"), "technician", 3, "Bhubaneswar Central", "9437200202", 1, now_iso),
        ("EMP-TEC-203", "Priya Ranjan Sethi (Line Tech)", "tech.priya@discom.gov.in", hash_password("Tech@123"), "technician", 10, "Cuttack City", "9437200203", 1, now_iso),
        ("EMP-TEC-204", "Manoj Parida (Rural Feeder Tech)", "tech.manoj@discom.gov.in", hash_password("Tech@123"), "technician", 12, "Khordha Rural", "9437200204", 1, now_iso),
    ]
    conn.executemany("""
        INSERT INTO employees (employee_id, name, official_email, password_hash, role, office_id, division, phone, is_available, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, employees_seed)

    # 4. Seed Consumers
    consumers_seed = [
        ("CON-884120", "Ananya Mohanty", "9861001122", "ananya@example.com", hash_password("Consumer@123"), "Domestic", "Plot 42, Saheed Nagar, Bhubaneswar", 1, now_iso),
        ("CON-773490", "Rajesh Patnaik", "9437003344", "rajesh@example.com", hash_password("Consumer@123"), "Commercial", "Shop 14, Link Road Market, Cuttack", 1, now_iso),
        ("CON-665210", "Kalinga Cold Storage Pvt Ltd", "9937005566", "ops@kalingacold.in", hash_password("Consumer@123"), "Industrial", "Plot B-19, Mancheswar Industrial Estate, Bhubaneswar", 1, now_iso),
        ("CON-551098", "Prakash Jena", "9861223344", "prakash.farmer@example.com", hash_password("Consumer@123"), "Agricultural", "Begunia Lift Irrigation Point, Khordha", 1, now_iso),
    ]
    conn.executemany("""
        INSERT INTO consumers (consumer_account_id, name, mobile, email, password_hash, default_consumer_category, default_address, is_verified, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, consumers_seed)

    offices_list = [dict(r) for r in conn.execute("SELECT * FROM offices").fetchall()]
    rules_map = {
        r["category_name"]: dict(r)
        for r in conn.execute("SELECT * FROM response_time_rules").fetchall()
    }

    # 5. Seed realistic operational tickets across statuses, divisions, and spatial outage clusters
    seed_tickets = [
        {
            "consumer_idx": 1,
            "consumer_cat": "Domestic",
            "desc": "URGENT: Overhead live electrical wire snapped after storm and is sparking on wet road outside Plot 45 Saheed Nagar Park!",
            "user_cat": None,
            "curr_lat": 20.2912, "curr_lng": 85.8448, "curr_addr": "Plot 42, Saheed Nagar, Bhubaneswar",
            "diff_loc": 1,
            "prob_lat": 20.2921, "prob_lng": 85.8460, "prob_addr": "Near Saheed Nagar Park Gate 2, Bhubaneswar",
            "area": "Saheed Nagar", "division": "Bhubaneswar Central", "rural": "Urban",
            "hours_ago": 0.8,
            "status": "Technician Assigned",
            "officer_id": 2, "tech_id": 6,
            "resolved_hours_after": None,
        },
        {
            "consumer_idx": 1,
            "consumer_cat": "Domestic",
            "desc": "Complete power outage in entire Lane 4 of Saheed Nagar since evening, transformer fuse blew with loud sound.",
            "user_cat": "Power interruption",
            "curr_lat": 20.2912, "curr_lng": 85.8448, "curr_addr": "Plot 42, Saheed Nagar, Bhubaneswar",
            "diff_loc": 0,
            "prob_lat": 20.2912, "prob_lng": 85.8448, "prob_addr": "Plot 42, Lane 4, Saheed Nagar, Bhubaneswar",
            "area": "Saheed Nagar", "division": "Bhubaneswar Central", "rural": "Urban",
            "hours_ago": 2.9,
            "status": "Under Investigation",
            "officer_id": 2, "tech_id": 5,
            "resolved_hours_after": None,
        },
        {
            "consumer_idx": 3,
            "consumer_cat": "Industrial",
            "desc": "Total power supply failure in Saheed Nagar East feeder affecting cold storage compressor line.",
            "user_cat": "Power interruption",
            "curr_lat": 20.3050, "curr_lng": 85.8540, "curr_addr": "Mancheswar Office, Bhubaneswar",
            "diff_loc": 1,
            "prob_lat": 20.2934, "prob_lng": 85.8472, "prob_addr": "Saheed Nagar East Sub-Feeder Pillar 9, Bhubaneswar",
            "area": "Saheed Nagar", "division": "Bhubaneswar Central", "rural": "Urban",
            "hours_ago": 3.5,
            "status": "Assigned to Office",
            "officer_id": 2, "tech_id": None,
            "resolved_hours_after": None,
        },
        {
            "consumer_idx": 2,
            "consumer_cat": "Commercial",
            "desc": "No electricity supply in Link Road Market Block B since morning, feeder tripped and still not restored.",
            "user_cat": "Power interruption",
            "curr_lat": 20.4632, "curr_lng": 85.8825, "curr_addr": "Shop 14, Link Road Market, Cuttack",
            "diff_loc": 0,
            "prob_lat": 20.4632, "prob_lng": 85.8825, "prob_addr": "Shop 14, Link Road Market, Cuttack",
            "area": "Link Road", "division": "Cuttack City", "rural": "Urban",
            "hours_ago": 5.4,  # Overdue (> 4h urban SLA!)
            "status": "Under Investigation",
            "officer_id": 3, "tech_id": 7,
            "resolved_hours_after": None,
        },
        {
            "consumer_idx": 1,
            "consumer_cat": "Domestic",
            "desc": "Received abnormally high monthly electricity bill of Rs 18,450 instead of normal Rs 1,400 due to wrong provisional meter reading.",
            "user_cat": "Billing disputes",
            "curr_lat": 20.2912, "curr_lng": 85.8448, "curr_addr": "Plot 42, Saheed Nagar, Bhubaneswar",
            "diff_loc": 0,
            "prob_lat": 20.2912, "prob_lng": 85.8448, "prob_addr": "Plot 42, Saheed Nagar, Bhubaneswar",
            "area": "Saheed Nagar", "division": "Bhubaneswar Central", "rural": "Urban",
            "hours_ago": 18.0,
            "status": "AI Classified",
            "officer_id": None, "tech_id": None,
            "resolved_hours_after": None,
        },
        {
            "consumer_idx": 4,
            "consumer_cat": "Agricultural",
            "desc": "Severe low voltage fluctuation on Begunia agricultural pump line, motor unable to start during irrigation hours.",
            "user_cat": "Voltage-related problems",
            "curr_lat": 20.1840, "curr_lng": 85.6190, "curr_addr": "Khordha Town Bus Stand",
            "diff_loc": 1,
            "prob_lat": 20.1985, "prob_lng": 85.5420, "prob_addr": "Begunia Lift Irrigation Point #3, Khordha Rural",
            "area": "Begunia", "division": "Khordha Rural", "rural": "Rural",
            "hours_ago": 9.8,
            "status": "Technician Assigned",
            "officer_id": 4, "tech_id": 8,
            "resolved_hours_after": None,
        },
        {
            "consumer_idx": 2,
            "consumer_cat": "Commercial",
            "desc": "Issue with shop connection and paper statement check needed urgently.",
            "user_cat": "Metering problems",  # Ambiguous short text to demonstrate low-confidence manual verification queue
            "curr_lat": 20.4632, "curr_lng": 85.8825, "curr_addr": "Shop 14, Link Road Market, Cuttack",
            "diff_loc": 0,
            "prob_lat": 20.4640, "prob_lng": 85.8810, "prob_addr": "Badambadi Commercial Complex, Cuttack",
            "area": "Badambadi", "division": "Cuttack City", "rural": "Urban",
            "hours_ago": 4.0,
            "status": "AI Classified",
            "officer_id": None, "tech_id": None,
            "resolved_hours_after": None,
        },
        {
            "consumer_idx": 1,
            "consumer_cat": "Domestic",
            "desc": "Cleared pending arrears online 7 hours ago with receipt TXN99812, please reconnect domestic meter supply immediately.",
            "user_cat": "Reconnection",
            "curr_lat": 20.3310, "curr_lng": 85.8220, "curr_addr": "Patia IT Park Office, Bhubaneswar",
            "diff_loc": 1,
            "prob_lat": 20.2740, "prob_lng": 85.8360, "prob_addr": "Flat 204, Bapuji Nagar, Bhubaneswar",
            "area": "Bapuji Nagar", "division": "Bhubaneswar Central", "rural": "Urban",
            "hours_ago": 26.0,
            "status": "Resolved",
            "officer_id": 2, "tech_id": 5,
            "resolved_hours_after": 4.2,
        },
        {
            "consumer_idx": 3,
            "consumer_cat": "Industrial",
            "desc": "Smart three-phase energy meter display went blank after lightning surge in Mancheswar Industrial Estate.",
            "user_cat": "Metering problems",
            "curr_lat": 20.3055, "curr_lng": 85.8552, "curr_addr": "Plot B-19, Mancheswar IE, Bhubaneswar",
            "diff_loc": 0,
            "prob_lat": 20.3055, "prob_lng": 85.8552, "prob_addr": "Plot B-19, Mancheswar IE, Bhubaneswar",
            "area": "Mancheswar", "division": "Bhubaneswar Central", "rural": "Urban",
            "hours_ago": 52.0,
            "status": "Resolved",
            "officer_id": 2, "tech_id": 6,
            "resolved_hours_after": 31.5,
        },
        {
            "consumer_idx": 4,
            "consumer_cat": "Agricultural",
            "desc": "Unannounced daily load shedding for 4 hours every afternoon on rural feeder without published schedule.",
            "user_cat": "Load shedding",
            "curr_lat": 20.1810, "curr_lng": 85.6150, "curr_addr": "Jatni Road, Khordha",
            "diff_loc": 0,
            "prob_lat": 20.1810, "prob_lng": 85.6150, "prob_addr": "Jatni Road Feeder-2, Khordha Rural",
            "area": "Jatni", "division": "Khordha Rural", "rural": "Rural",
            "hours_ago": 38.0,
            "status": "Resolved",
            "officer_id": 4, "tech_id": 8,
            "resolved_hours_after": 8.4,
        },
    ]

    consumers_rows = {
        r["id"]: dict(r) for r in conn.execute("SELECT * FROM consumers").fetchall()
    }

    for idx, item in enumerate(seed_tickets, start=1):
        c_row = consumers_rows[item["consumer_idx"]]
        reg_dt = now - timedelta(hours=item["hours_ago"])
        reg_iso = reg_dt.isoformat(timespec="seconds")
        ticket_id = f"ECMS-2026-{1000 + idx}"

        cls_res = classifier_singleton.classify(
            description=item["desc"],
            user_selected_category=item["user_cat"],
            consumer_category=item["consumer_cat"],
        )
        cat = cls_res["effective_category"]
        rule = rules_map[cat]
        is_rural = item["rural"].lower() == "rural"
        sla_hrs = rule["sla_hours_rural"] if is_rural else rule["sla_hours_urban"]

        rt_res = router_singleton.route(
            category=cat,
            problem_lat=item["prob_lat"],
            problem_lng=item["prob_lng"],
            problem_division=item["division"],
            consumer_category=item["consumer_cat"],
            is_safety_critical=cls_res["is_safety_critical"],
            offices=offices_list,
        )
        rec_office = rt_res["recommended_office"]
        office_id = rec_office["id"] if rec_office else 1

        est_res = estimator_singleton.estimate(
            category=cat,
            registered_at=reg_dt,
            official_sla_hours=sla_hrs,
            is_rural=is_rural,
            consumer_category=item["consumer_cat"],
            is_safety_critical=cls_res["is_safety_critical"],
            office_workload=5,
            technician_count=rec_office["technician_count"] if rec_office else 4,
            current_status=item["status"],
            now=now,
        )

        resolved_at_iso = None
        res_summary = ""
        act_taken = ""
        if item["status"] == "Resolved" and item["resolved_hours_after"]:
            res_dt = reg_dt + timedelta(hours=item["resolved_hours_after"])
            resolved_at_iso = res_dt.isoformat(timespec="seconds")
            res_summary = f"Issue verified on site and resolved within {item['resolved_hours_after']} hours."
            act_taken = "Field inspection completed, fault rectified, and supply parameters verified with consumer."

        cur = conn.execute("""
            INSERT INTO complaints (
                ticket_id, consumer_id, consumer_account_id, consumer_name, consumer_mobile, consumer_email,
                consumer_category, channel, description, user_selected_category, final_category,
                priority, is_safety_critical, safety_hazards_json,
                consumer_curr_lat, consumer_curr_lng, consumer_curr_address, is_different_location,
                problem_lat, problem_lng, problem_address, problem_area, problem_division, segment_rural_urban,
                current_status, assigned_office_id, assigned_officer_id, assigned_technician_id, routing_reason,
                registered_at, official_sla_hours, official_deadline_at,
                predicted_resolution_hours, predicted_resolution_at, estimate_basis,
                deadline_violation_prob, risk_category, needs_manual_verification,
                resolved_at, resolution_summary, actions_taken
            ) VALUES (
                ?, ?, ?, ?, ?, ?, ?, 'Consumer Web Portal', ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            )
        """, (
            ticket_id, c_row["id"], c_row["consumer_account_id"], c_row["name"], c_row["mobile"], c_row["email"],
            item["consumer_cat"], item["desc"], item["user_cat"], cat,
            est_res["priority"], 1 if cls_res["is_safety_critical"] else 0, json.dumps(cls_res["safety_hazards"]),
            item["curr_lat"], item["curr_lng"], item["curr_addr"], item["diff_loc"],
            item["prob_lat"], item["prob_lng"], item["prob_addr"], item["area"], item["division"], item["rural"],
            item["status"], office_id, item["officer_id"], item["tech_id"], rt_res["routing_reason"],
            reg_iso, sla_hrs, est_res["official_deadline_at"],
            est_res["estimated_hours"], est_res["predicted_resolution_at"], est_res["estimate_basis"],
            est_res["violation_probability"], est_res["risk_category"],
            1 if cls_res["needs_manual_verification"] else 0,
            resolved_at_iso, res_summary, act_taken,
        ))
        cid = cur.lastrowid

        conn.execute("""
            INSERT INTO ai_predictions (
                complaint_id, predicted_category, confidence_score, top_probabilities_json,
                ambiguous_flag, explanation_text, model_label,
                recommended_office_id, routing_explanation,
                estimated_hours, estimate_basis, violation_probability, risk_level, risk_factors_json,
                created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            cid, cls_res["predicted_category"], cls_res["confidence_score"],
            json.dumps(cls_res["top_probabilities"]),
            1 if cls_res["ambiguous_flag"] else 0, cls_res["explanation_text"], cls_res["model_label"],
            office_id, rt_res["routing_reason"],
            est_res["estimated_hours"], est_res["estimate_basis"],
            est_res["violation_probability"], est_res["risk_category"], json.dumps(est_res["risk_factors"]),
            reg_iso,
        ))

        # Populate realistic audit history steps up to current_status
        conn.execute("""
            INSERT INTO complaint_history (complaint_id, status_from, status_to, actor_type, actor_name, action_title, remarks, created_at)
            VALUES (?, NULL, 'Submitted', 'Consumer', ?, 'Complaint Registered', ?, ?)
        """, (cid, c_row["name"], f"Problem location recorded at {item['prob_addr']}", reg_iso))

        t_ai = (reg_dt + timedelta(minutes=1)).isoformat(timespec="seconds")
        conn.execute("""
            INSERT INTO complaint_history (complaint_id, status_from, status_to, actor_type, actor_name, action_title, remarks, created_at)
            VALUES (?, 'Submitted', 'AI Classified', 'System/AI', 'ECMS AI Triage Engine', 'AI Classification & SLA Triage', ?, ?)
        """, (cid, f"Classified as '{cat}' (conf {cls_res['confidence_score']*100:.1f}%). Routed to {rec_office['name']}.", t_ai))

        if item["status"] in ("Assigned to Office", "Under Investigation", "Technician Assigned", "Resolved"):
            t_off = (reg_dt + timedelta(minutes=8)).isoformat(timespec="seconds")
            conn.execute("""
                INSERT INTO complaint_history (complaint_id, status_from, status_to, actor_type, actor_name, action_title, remarks, created_at)
                VALUES (?, 'AI Classified', 'Assigned to Office', 'System/AI', 'Intelligent Router', 'Assigned to Resolving Office', ?, ?)
            """, (cid, rt_res["routing_reason"], t_off))

        if item["status"] in ("Under Investigation", "Technician Assigned", "Resolved"):
            t_inv = (reg_dt + timedelta(minutes=22)).isoformat(timespec="seconds")
            conn.execute("""
                INSERT INTO complaint_history (complaint_id, status_from, status_to, actor_type, actor_name, action_title, remarks, created_at)
                VALUES (?, 'Assigned to Office', 'Under Investigation', 'Employee', 'Section Duty Officer', 'Accepted for Investigation', 'Preliminary feeder & consumer ledger check initiated.', ?)
            """, (cid, t_inv))

        if item["status"] in ("Technician Assigned", "Resolved"):
            t_tec = (reg_dt + timedelta(minutes=35)).isoformat(timespec="seconds")
            conn.execute("""
                INSERT INTO complaint_history (complaint_id, status_from, status_to, actor_type, actor_name, action_title, remarks, created_at)
                VALUES (?, 'Under Investigation', 'Technician Assigned', 'Employee', 'Section Duty Officer', 'Field Technician Dispatched', 'Field crew dispatched to exact complaint coordinates.', ?)
            """, (cid, t_tec))

        if item["status"] == "Resolved" and resolved_at_iso:
            conn.execute("""
                INSERT INTO complaint_history (complaint_id, status_from, status_to, actor_type, actor_name, action_title, remarks, created_at)
                VALUES (?, 'Technician Assigned', 'Resolved', 'Employee', 'Field Resolution Crew', 'Complaint Resolved', ?, ?)
            """, (cid, res_summary, resolved_at_iso))
            conn.execute("""
                INSERT INTO resolution_records (complaint_id, resolved_by_employee_id, resolved_by_name, inspection_notes, actions_taken, resolution_summary, resolved_at)
                VALUES (?, ?, 'Field Resolution Crew', 'On-site parameter verification passed.', ?, ?, ?)
            """, (cid, item["tech_id"], act_taken, res_summary, resolved_at_iso))

        if cls_res["is_safety_critical"]:
            conn.execute("""
                INSERT INTO notifications (recipient_type, division, complaint_id, title, message, severity, created_at)
                VALUES ('division', ?, ?, ?, ?, 'critical', ?)
            """, (
                item["division"], cid,
                f"CRITICAL SAFETY ESCALATION: {ticket_id}",
                f"{'; '.join(cls_res['safety_hazards'])} at {item['prob_addr']}. Immediate dispatch required!",
                reg_iso,
            ))

    conn.commit()
