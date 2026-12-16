"""JWT-style HMAC token authentication & role-based access control middleware."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import time
from functools import wraps
from typing import Callable

from flask import g, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash

SECRET_KEY = os.getenv("ECMS_SECRET_KEY", "ecms-onprem-hmac-secret-key-change-in-prod-2026")
TOKEN_TTL_SECONDS = 60 * 60 * 12  # 12 hours


def hash_password(plain: str) -> str:
    return generate_password_hash(plain)


def verify_password(pwhash: str, plain: str) -> bool:
    return check_password_hash(pwhash, plain)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(s: str) -> bytes:
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s + pad)


def create_token(payload: dict, ttl: int = TOKEN_TTL_SECONDS) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    body = {
        **payload,
        "iat": int(time.time()),
        "exp": int(time.time()) + ttl,
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    b_b64 = _b64url_encode(json.dumps(body, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{b_b64}".encode("ascii")
    sig = hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{b_b64}.{_b64url_encode(sig)}"


def decode_token(token: str) -> dict | None:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        h_b64, b_b64, s_b64 = parts
        signing_input = f"{h_b64}.{b_b64}".encode("ascii")
        expected_sig = hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(s_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None
        payload = json.loads(_b64url_decode(b_b64).decode("utf-8"))
        if payload.get("exp", 0) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def get_bearer_payload() -> dict | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:].strip()
        return decode_token(token)
    token_q = request.args.get("token", "").strip()
    if token_q:
        return decode_token(token_q)
    return None


def require_consumer(fn: Callable) -> Callable:
    """Ensure caller is an authenticated Consumer (never mixed with Provider tokens)."""
    @wraps(fn)
    def wrapper(*args, **kwargs):
        payload = get_bearer_payload()
        if not payload or payload.get("portal") != "consumer":
            return jsonify({"error": "Consumer authentication required."}), 401
        g.consumer = payload
        return fn(*args, **kwargs)
    return wrapper


def require_employee(allowed_roles: tuple[str, ...] | None = None) -> Callable:
    """Ensure caller is an authenticated Electricity Provider Employee with required role."""
    def decorator(fn: Callable) -> Callable:
        @wraps(fn)
        def wrapper(*args, **kwargs):
            payload = get_bearer_payload()
            if not payload or payload.get("portal") != "provider":
                return jsonify({"error": "Authorized department employee login required."}), 401
            if allowed_roles and payload.get("role") not in allowed_roles:
                return jsonify({"error": f"Insufficient permissions. Required role: {', '.join(allowed_roles)}"}), 403
            g.employee = payload
            return fn(*args, **kwargs)
        return wrapper
    return decorator
