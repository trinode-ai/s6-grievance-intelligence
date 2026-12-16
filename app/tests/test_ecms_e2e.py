"""End-to-end integration tests for the AI-Powered Electricity Complaint Management System."""

from __future__ import annotations

import os
import sys
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent.parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from backend.database import DB_PATH, init_db
import server


def run_all_tests() -> None:
    # Reset DB cleanly before running E2E suite so initial seed + flows are deterministic
    if DB_PATH.exists():
        os.remove(DB_PATH)
    init_db()

    client = server.app.test_client()

    # 1. Verify SPA index & legacy endpoints
    r_home = client.get("/")
    assert r_home.status_code == 200, f"Expected 200 on /, got {r_home.status_code}"
    assert client.get("/consumer/login").status_code == 200
    assert client.get("/provider/login").status_code == 200
    assert client.get("/api/kpis").status_code == 200
    assert client.get("/api/queue").status_code == 200

    # 2. Separate Consumer Registration + OTP Verification + Forgot Password
    r_reg = client.post("/api/auth/consumer/register", json={
        "name": "Debasish Rout",
        "mobile": "9861998877",
        "email": "debasish@example.com",
        "consumer_account_id": "CON-990011",
        "default_consumer_category": "Domestic",
        "password": "Password123",
    })
    assert r_reg.status_code == 201, r_reg.get_json()
    otp = r_reg.get_json()["simulated_otp"]

    r_ver = client.post("/api/auth/consumer/verify-otp", json={
        "identifier": "debasish@example.com",
        "otp_code": otp,
    })
    assert r_ver.status_code == 200, r_ver.get_json()
    new_consumer_token = r_ver.get_json()["token"]

    # Consumer token MUST NOT access Provider Portal endpoints
    r_cross = client.get(
        "/api/provider/dashboard",
        headers={"Authorization": f"Bearer {new_consumer_token}"},
    )
    assert r_cross.status_code == 401

    # Forgot password flow
    r_fp_req = client.post("/api/auth/consumer/forgot-password/request", json={
        "identifier": "debasish@example.com",
        "consumer_account_id": "CON-990011",
    })
    assert r_fp_req.status_code == 200
    r_fp_rst = client.post("/api/auth/consumer/forgot-password/reset", json={
        "identifier": "debasish@example.com",
        "otp_code": r_fp_req.get_json()["simulated_otp"],
        "new_password": "NewPassword456",
    })
    assert r_fp_rst.status_code == 200

    # 3. Dual-Location Complaint Registration (Fault at remote location != Consumer current GPS)
    r_sub = client.post(
        "/api/consumer/complaints",
        headers={"Authorization": f"Bearer {new_consumer_token}"},
        json={
            "description": "Fallen live electrical wire sparking near village primary school transformer after heavy wind",
            "consumer_category": "Domestic",
            "user_selected_category": "AUTO",
            "consumer_curr_lat": 20.3489,
            "consumer_curr_lng": 85.8165,
            "consumer_curr_address": "Infocity Office Campus, Patia, Bhubaneswar",
            "is_different_location": True,
            "problem_lat": 20.1991,
            "problem_lng": 85.5431,
            "problem_address": "Near Primary School Gate, Begunia, Khordha",
            "problem_area": "Begunia",
            "problem_division": "Khordha Rural",
            "segment_rural_urban": "Rural",
        },
    )
    assert r_sub.status_code == 201, r_sub.get_json()
    sub_data = r_sub.get_json()
    new_ticket_id = sub_data["ticket_id"]
    assert sub_data["is_safety_critical"] is True
    assert sub_data["priority"] == "Critical / Safety"
    assert sub_data["risk_category"] == "Critical / Safety Priority"

    # Consumer isolation check: Debasish CANNOT access Ananya's ticket ECMS-2026-1001
    r_other = client.get(
        "/api/consumer/complaints/ECMS-2026-1001",
        headers={"Authorization": f"Bearer {new_consumer_token}"},
    )
    assert r_other.status_code == 404

    # Consumer followup check
    r_fup = client.post(
        f"/api/consumer/complaints/{new_ticket_id}/followup",
        headers={"Authorization": f"Bearer {new_consumer_token}"},
        json={"remarks": "Barricaded road 20m away with locals while waiting for lineman."},
    )
    assert r_fup.status_code == 200

    # 4. Separate Provider Authentication & RBAC Checks
    r_tech_login = client.post("/api/auth/provider/login", json={
        "employee_id": "EMP-TEC-201",
        "official_email": "tech.ramesh@discom.gov.in",
        "password": "Tech@123",
    })
    assert r_tech_login.status_code == 200
    tech_token = r_tech_login.get_json()["token"]

    # Technician cannot alter Admin SLA rules (403 Forbidden)
    r_rule_forbid = client.put(
        "/api/provider/rules/1",
        headers={"Authorization": f"Bearer {tech_token}"},
        json={"sla_hours_urban": 5.0, "sla_hours_rural": 10.0},
    )
    assert r_rule_forbid.status_code == 403

    # Admin login
    r_adm_login = client.post("/api/auth/provider/login", json={
        "employee_id": "EMP-ADM-001",
        "official_email": "admin@discom.gov.in",
        "password": "Admin@123",
    })
    assert r_adm_login.status_code == 200
    adm_token = r_adm_login.get_json()["token"]

    # Admin updates configurable SLA rule
    r_rule_ok = client.put(
        "/api/provider/rules/1",
        headers={"Authorization": f"Bearer {adm_token}"},
        json={"sla_hours_urban": 6.0, "sla_hours_rural": 12.0},
    )
    assert r_rule_ok.status_code == 200

    # 5. GIS Map verifies marker uses ACTUAL PROBLEM LOCATION (20.1991, 85.5431), NOT consumer's Patia GPS (20.3489)
    r_map = client.get(
        "/api/provider/map",
        headers={"Authorization": f"Bearer {adm_token}"},
    )
    assert r_map.status_code == 200
    map_data = r_map.get_json()
    target_marker = next(m for m in map_data["markers"] if m["ticket_id"] == new_ticket_id)
    assert abs(target_marker["lat"] - 20.1991) < 1e-4
    assert target_marker["marker_color"] == "red"
    assert len(map_data["clusters"]) >= 2

    # 6. Officer AI Category Verification / Override + Assignment + Technician Resolution
    r_verify = client.post(
        f"/api/provider/complaints/{new_ticket_id}/verify-category",
        headers={"Authorization": f"Bearer {adm_token}"},
        json={
            "confirmed_category": "Power interruption",
            "correction_note": "Confirmed snapped LT phase conductor causing feeder interruption & hazard.",
            "auto_reroute": True,
        },
    )
    assert r_verify.status_code == 200

    r_assign = client.post(
        f"/api/provider/complaints/{new_ticket_id}/assign",
        headers={"Authorization": f"Bearer {adm_token}"},
        json={
            "technician_id": 5,
            "assignment_note": "Immediate make-safe & conductor jointing dispatch.",
        },
    )
    assert r_assign.status_code == 200
    assert r_assign.get_json()["current_status"] == "Technician Assigned"

    r_resolve = client.post(
        f"/api/provider/complaints/{new_ticket_id}/status",
        headers={"Authorization": f"Bearer {tech_token}"},
        json={
            "status": "Resolved",
            "remarks": "Isolated feeder, jointed snapped conductor, verified earth clearance.",
            "actions_taken": "Feeder isolated, LT conductor replaced & tensioned, supply restored.",
            "resolution_summary": "Hazard cleared and stable supply restored at school feeder.",
        },
    )
    assert r_resolve.status_code == 200

    # Check detail audit history & preserved original vs human-confirmed category
    r_det = client.get(
        f"/api/provider/complaints/{new_ticket_id}",
        headers={"Authorization": f"Bearer {adm_token}"},
    )
    det_json = r_det.get_json()
    assert det_json["complaint"]["current_status"] == "Resolved"
    assert det_json["ai_prediction"]["human_confirmed_category"] == "Power interruption"
    assert det_json["ai_prediction"]["predicted_category"] != ""
    assert len(det_json["history"]) >= 5

    # Reset DB back to clean initial seed state for user launch
    os.remove(DB_PATH)
    init_db()
    print("ALL END-TO-END ECMS TESTS PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    run_all_tests()
