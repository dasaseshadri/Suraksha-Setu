"""Dummy volunteer sign-in (NOT PRODUCTION) and the scoping that keeps one volunteer out of another's families.

Sign-in is a picker: the browser lists the sample volunteers and posts one id; the server answers with an HMAC-signed,
HttpOnly cookie. There is no password, so this protects nothing on a shared machine. It exists so every route already
goes through one place, `current_volunteer`, which real authentication replaces later without touching the routes.

SQLite has no row-level security, so access is scoped in code: every route that touches a family must depend on
`scoped_beneficiary`, which only returns families assigned to the signed-in volunteer. Anything else is a 404 (never
a 403, so ids do not leak) and a 'denied' audit row.
"""
import base64
import binascii
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import threading
import time
from collections import deque
from typing import Annotated

from backend.db.core import audit, get_db
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel

COOKIE = "suraksha_session"
TTL_SECONDS = 12 * 3600
LOGINS_PER_MINUTE = 30

router = APIRouter(prefix="/api/auth", tags=["auth"])
Db = Annotated[sqlite3.Connection, Depends(get_db)]

_fallback_secret = secrets.token_bytes(32)  # per process: restarting the server signs everyone out
_login_hits: deque[float] = deque()
_login_lock = threading.Lock()


def _secret() -> bytes:
    env = os.environ.get("SURAKSHA_SESSION_SECRET")
    return env.encode() if env else _fallback_secret


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _unb64(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


def sign(volunteer_id: int, ttl: int = TTL_SECONDS, now: float | None = None) -> str:
    body = _b64(json.dumps({"vid": volunteer_id, "exp": int((now or time.time()) + ttl)}).encode())
    return f"{body}.{_b64(hmac.new(_secret(), body.encode(), hashlib.sha256).digest())}"


def verify(token: str | None, now: float | None = None) -> int | None:
    """The volunteer id inside a valid, unexpired token; None for anything else."""
    try:
        body, mac = (token or "").split(".")
        if not hmac.compare_digest(_unb64(mac), hmac.new(_secret(), body.encode(), hashlib.sha256).digest()):
            return None
        claims = json.loads(_unb64(body))
        return int(claims["vid"]) if claims["exp"] > (now or time.time()) else None
    except (ValueError, KeyError, TypeError, binascii.Error):
        return None


def current_volunteer(request: Request, db: Db) -> sqlite3.Row:
    vid = verify(request.cookies.get(COOKIE))
    row = db.execute("SELECT id, full_name FROM users WHERE id = ? AND role = 'field_worker'", (vid,)).fetchone() if vid else None
    if row is None:
        raise HTTPException(401, "unauthenticated")
    return row


CurrentVolunteer = Annotated[sqlite3.Row, Depends(current_volunteer)]


def scoped_beneficiary(beneficiary_id: int, volunteer: CurrentVolunteer, db: Db) -> sqlite3.Row:
    """The beneficiary row, only if assigned to the signed-in volunteer. Routes with {beneficiary_id} depend on this."""
    row = db.execute("SELECT * FROM beneficiaries WHERE id = ? AND assigned_field_worker_id = ?",
                     (beneficiary_id, volunteer["id"])).fetchone()
    if row is None:
        if db.execute("SELECT 1 FROM beneficiaries WHERE id = ?", (beneficiary_id,)).fetchone():
            audit(db, volunteer["id"], "view_family", "beneficiary", beneficiary_id, "denied")
        raise HTTPException(404, "not_found")
    return row


ScopedBeneficiary = Annotated[sqlite3.Row, Depends(scoped_beneficiary)]


class LoginRequest(BaseModel):
    volunteer_id: int


@router.get("/volunteers")
def list_volunteers(db: Db):
    """The sample volunteers the picker offers, with how many families each has."""
    rows = db.execute(
        "SELECT u.id, u.full_name AS name, count(b.id) AS families FROM users u "
        "LEFT JOIN beneficiaries b ON b.assigned_field_worker_id = u.id WHERE u.role = 'field_worker' GROUP BY u.id ORDER BY u.id"
    ).fetchall()
    return [dict(r) for r in rows]


@router.post("/login")
def login(req: LoginRequest, response: Response, db: Db):
    now = time.monotonic()
    with _login_lock:
        while _login_hits and now - _login_hits[0] >= 60:
            _login_hits.popleft()
        if len(_login_hits) >= LOGINS_PER_MINUTE:
            raise HTTPException(429, "rate_limited", headers={"Retry-After": "60"})
        _login_hits.append(now)
    row = db.execute("SELECT id, full_name FROM users WHERE id = ? AND role = 'field_worker'", (req.volunteer_id,)).fetchone()
    if row is None:  # account_status is deliberately ignored: the sample accounts are all 'disabled'
        raise HTTPException(404, "unknown_volunteer")
    response.set_cookie(COOKIE, sign(row["id"]), max_age=TTL_SECONDS, httponly=True, samesite="lax", path="/")
    return {"id": row["id"], "name": row["full_name"]}


@router.post("/logout", status_code=204)
def logout(response: Response):
    response.delete_cookie(COOKIE, path="/")


@router.get("/me")
def me(volunteer: CurrentVolunteer):
    return {"id": volunteer["id"], "name": volunteer["full_name"]}
