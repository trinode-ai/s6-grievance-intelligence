"""Separate authentication endpoints for Consumers vs. Electricity Provider Employees."""

from __future__ import annotations

import random
import sqlite3
from datetime import datetime, timedelta

from flask import Blueprint, g, jsonify, request

from .auth import (
    create_token,
    hash_password,
    require_consumer,
    require_employee,
    verify_password,
)
from .database import get_db

auth_bp = Blueprint("auth_bp", __name__, url_prefix="/api/auth")


def _issue_otp(conn: sqlite3.Connection, identifier: str, purpose: str) -> str:
    otp_code = f"{random.randint(100000, 999999)}"
    now = datetime.now()
    exp = (now + timedelta(minutes=10)).isoformat(timespec="seconds")
    conn.execute("""
        INSERT INTO otp_challenges (identifier, purpose, otp_code, expires_at, verified, created_at)
        VALUES (?, ?, ?, ?, 0, ?)
    """, (identifier.lower().strip(), purpose, otp_code, exp, now.isoformat(timespec="seconds")))
    conn.commit()
    return otp_code


def _verify_otp_code(conn: sqlite3.Connection, identifier: str, otp_code: str) -> bool:
    row = conn.execute("""
        SELECT id, otp_code, expires_at
        FROM otp_challenges
        WHERE identifier = ? AND verified = 0
        ORDER BY id DESC LIMIT 1
    """, (identifier.lower().strip(),)).fetchone()
    if not row:
        return False
    if row["otp_code"] != otp_code.strip():
        return False
    if datetime.fromisoformat(row["expires_at"]) < datetime.now():
        return False
    conn.execute("UPDATE otp_challenges SET verified = 1 WHERE id = ?", (row["id"],))
    conn.commit()
    return True


# =========================================================================
# A. CONSUMER AUTHENTICATION (Strictly isolated from Provider Auth)
# =========================================================================

@auth_bp.route("/consumer/register", methods=["POST"])
def consumer_register():
    data = request.get_json(force=True) or {}
    name = (data.get("name") or "").strip()
    mobile = (data.get("mobile") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""
    account_id = (data.get("consumer_account_id") or "").strip().upper()
    default_cat = (data.get("default_consumer_category") or "Domestic").strip()
    default_addr = (data.get("default_address") or "").strip()

    if not all([name, mobile, email, password, account_id]):
        return jsonify({"error": "Name, mobile number, email, consumer/account ID, and password are required."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters long."}), 400

    conn = get_db()
    try:
        existing = conn.execute("""
            SELECT consumer_account_id, mobile, email FROM consumers
            WHERE consumer_account_id = ? OR mobile = ? OR email = ?
        """, (account_id, mobile, email)).fetchone()
        if existing:
            return jsonify({"error": "A consumer with this Account ID, mobile number, or email is already registered."}), 409

        now_iso = datetime.now().isoformat(timespec="seconds")
        conn.execute("""
            INSERT INTO consumers (
                consumer_account_id, name, mobile, email, password_hash,
                default_consumer_category, default_address, is_verified, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
        """, (account_id, name, mobile, email, hash_password(password), default_cat, default_addr, now_iso))
        conn.commit()

        otp = _issue_otp(conn, email, "consumer_register")
        return jsonify({
            "requires_otp": True,
            "identifier": email,
            "simulated_otp": otp,
            "message": "Registration saved. Please verify the 6-digit OTP sent to your mobile/email.",
        }), 201
    finally:
        conn.close()


@auth_bp.route("/consumer/login", methods=["POST"])
def consumer_login():
    data = request.get_json(force=True) or {}
    identifier = (data.get("identifier") or "").strip()
    password = data.get("password") or ""

    if not identifier or not password:
        return jsonify({"error": "Please enter your registered email or mobile number and password."}), 400

    conn = get_db()
    try:
        row = conn.execute("""
            SELECT * FROM consumers
            WHERE LOWER(email) = ? OR mobile = ?
        """, (identifier.lower(), identifier)).fetchone()
        if not row or not verify_password(row["password_hash"], password):
            return jsonify({"error": "Invalid email/mobile or password."}), 401

        otp = _issue_otp(conn, row["email"], "consumer_login")
        masked_mob = f"******{row['mobile'][-4:]}" if len(row["mobile"]) >= 4 else row["mobile"]
        return jsonify({
            "requires_otp": True,
            "identifier": row["email"],
            "simulated_otp": otp,
            "masked_mobile": masked_mob,
            "consumer_name": row["name"],
            "message": f"Credentials verified. Enter the 6-digit OTP sent to {masked_mob} / {row['email']}.",
        })
    finally:
        conn.close()


@auth_bp.route("/consumer/verify-otp", methods=["POST"])
def consumer_verify_otp():
    data = request.get_json(force=True) or {}
    identifier = (data.get("identifier") or "").strip().lower()
    otp_code = (data.get("otp_code") or "").strip()

    if not identifier or not otp_code:
        return jsonify({"error": "Identifier and OTP code are required."}), 400

    conn = get_db()
    try:
        row = conn.execute(
            "SELECT * FROM consumers WHERE LOWER(email) = ? OR mobile = ?",
            (identifier, identifier),
        ).fetchone()
        if not row:
            return jsonify({"error": "Consumer account not found."}), 404

        if not _verify_otp_code(conn, row["email"], otp_code):
            return jsonify({"error": "Invalid or expired OTP code."}), 401

        conn.execute("UPDATE consumers SET is_verified = 1 WHERE id = ?", (row["id"],))
        conn.commit()

        token = create_token({
            "portal": "consumer",
            "consumer_db_id": row["id"],
            "consumer_account_id": row["consumer_account_id"],
            "name": row["name"],
            "email": row["email"],
            "mobile": row["mobile"],
        })
        return jsonify({
            "token": token,
            "consumer": {
                "id": row["id"],
                "consumer_account_id": row["consumer_account_id"],
                "name": row["name"],
                "mobile": row["mobile"],
                "email": row["email"],
                "default_consumer_category": row["default_consumer_category"],
                "default_address": row["default_address"],
            },
        })
    finally:
        conn.close()


@auth_bp.route("/consumer/resend-otp", methods=["POST"])
def consumer_resend_otp():
    data = request.get_json(force=True) or {}
    identifier = (data.get("identifier") or "").strip().lower()
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT email FROM consumers WHERE LOWER(email) = ? OR mobile = ?",
            (identifier, identifier),
        ).fetchone()
        if not row:
            return jsonify({"error": "Consumer account not found."}), 404
        otp = _issue_otp(conn, row["email"], "consumer_resend")
        return jsonify({
            "identifier": row["email"],
            "simulated_otp": otp,
            "message": "A new 6-digit OTP has been issued.",
        })
    finally:
        conn.close()


@auth_bp.route("/consumer/forgot-password/request", methods=["POST"])
def consumer_forgot_password_request():
    data = request.get_json(force=True) or {}
    identifier = (data.get("identifier") or "").strip().lower()
    account_id = (data.get("consumer_account_id") or "").strip().upper()

    if not identifier or not account_id:
        return jsonify({"error": "Registered email/mobile and Consumer Account ID are required."}), 400

    conn = get_db()
    try:
        row = conn.execute("""
            SELECT email FROM consumers
            WHERE (LOWER(email) = ? OR mobile = ?) AND consumer_account_id = ?
        """, (identifier, identifier, account_id)).fetchone()
        if not row:
            return jsonify({"error": "No matching consumer found for the given Email/Mobile and Consumer ID."}), 404

        otp = _issue_otp(conn, row["email"], "consumer_reset_password")
        return jsonify({
            "identifier": row["email"],
            "simulated_otp": otp,
            "message": "Password reset OTP generated. Verify OTP to set a new password.",
        })
    finally:
        conn.close()


@auth_bp.route("/consumer/forgot-password/reset", methods=["POST"])
def consumer_forgot_password_reset():
    data = request.get_json(force=True) or {}
    identifier = (data.get("identifier") or "").strip().lower()
    otp_code = (data.get("otp_code") or "").strip()
    new_password = data.get("new_password") or ""

    if not identifier or not otp_code or len(new_password) < 6:
        return jsonify({"error": "Valid OTP and a new password (min 6 characters) are required."}), 400

    conn = get_db()
    try:
        row = conn.execute("SELECT id, email FROM consumers WHERE LOWER(email) = ?", (identifier,)).fetchone()
        if not row or not _verify_otp_code(conn, row["email"], otp_code):
            return jsonify({"error": "Invalid or expired OTP code."}), 401

        conn.execute(
            "UPDATE consumers SET password_hash = ? WHERE id = ?",
            (hash_password(new_password), row["id"]),
        )
        conn.commit()
        return jsonify({"message": "Password updated successfully. You may now sign in."})
    finally:
        conn.close()


@auth_bp.route("/consumer/me", methods=["GET"])
@require_consumer
def consumer_me():
    conn = get_db()
    try:
        row = conn.execute("SELECT * FROM consumers WHERE id = ?", (g.consumer["consumer_db_id"],)).fetchone()
        if not row:
            return jsonify({"error": "Consumer not found."}), 404
        return jsonify({
            "id": row["id"],
            "consumer_account_id": row["consumer_account_id"],
            "name": row["name"],
            "mobile": row["mobile"],
            "email": row["email"],
            "default_consumer_category": row["default_consumer_category"],
            "default_address": row["default_address"],
        })
    finally:
        conn.close()


# =========================================================================
# B. ELECTRICITY PROVIDER AUTHENTICATION (Authorized Department Personnel)
# =========================================================================

@auth_bp.route("/provider/login", methods=["POST"])
def provider_login():
    data = request.get_json(force=True) or {}
    employee_id = (data.get("employee_id") or "").strip().upper()
    official_email = (data.get("official_email") or "").strip().lower()
    password = data.get("password") or ""

    if not employee_id or not official_email or not password:
        return jsonify({"error": "Employee ID, Official Email, and Password are all required."}), 400

    conn = get_db()
    try:
        row = conn.execute("""
            SELECT e.*, o.name AS office_name, o.office_type, o.subdivision
            FROM employees e
            LEFT JOIN offices o ON o.id = e.office_id
            WHERE UPPER(e.employee_id) = ? AND LOWER(e.official_email) = ?
        """, (employee_id, official_email)).fetchone()

        if not row or not verify_password(row["password_hash"], password):
            return jsonify({"error": "Unauthorized credentials. Verify Employee ID, Official Email, and Password."}), 401

        token = create_token({
            "portal": "provider",
            "employee_db_id": row["id"],
            "employee_id": row["employee_id"],
            "name": row["name"],
            "official_email": row["official_email"],
            "role": row["role"],
            "division": row["division"],
            "office_id": row["office_id"],
        })
        return jsonify({
            "token": token,
            "employee": {
                "id": row["id"],
                "employee_id": row["employee_id"],
                "name": row["name"],
                "official_email": row["official_email"],
                "role": row["role"],
                "division": row["division"],
                "office_id": row["office_id"],
                "office_name": row["office_name"],
                "office_type": row["office_type"],
                "subdivision": row["subdivision"],
            },
        })
    finally:
        conn.close()


@auth_bp.route("/provider/me", methods=["GET"])
@require_employee()
def provider_me():
    conn = get_db()
    try:
        row = conn.execute("""
            SELECT e.*, o.name AS office_name, o.office_type, o.subdivision
            FROM employees e
            LEFT JOIN offices o ON o.id = e.office_id
            WHERE e.id = ?
        """, (g.employee["employee_db_id"],)).fetchone()
        if not row:
            return jsonify({"error": "Employee record not found."}), 404
        return jsonify({
            "id": row["id"],
            "employee_id": row["employee_id"],
            "name": row["name"],
            "official_email": row["official_email"],
            "role": row["role"],
            "division": row["division"],
            "office_id": row["office_id"],
            "office_name": row["office_name"],
            "office_type": row["office_type"],
            "subdivision": row["subdivision"],
        })
    finally:
        conn.close()
