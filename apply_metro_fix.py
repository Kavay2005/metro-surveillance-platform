#!/usr/bin/env python3
"""Apply the Metro Platform live-stream and Brevo first-admin onboarding fix.

Run from the repository root after checking out the intended branch:
    python apply_metro_fix.py

The script creates a timestamped backup before replacing files. It is deliberately
strict: if a required source anchor is missing, it stops rather than partially
rewriting an unexpected repository version.
"""
from __future__ import annotations

import argparse
import re
import shutil
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path.cwd()
STAGED: dict[str, str] = {}

if not (ROOT / "backend/main.py").is_file() or not (ROOT / "frontend/src/pages/Zones.tsx").is_file():
    print("ERROR: Run this script from the metro-surveillance-platform repository root.", file=sys.stderr)
    sys.exit(2)


def _create_backup_dir() -> Path:
    return ROOT / f".metro-fix-backup-{datetime.now().strftime('%Y%m%d-%H%M%S')}"


def read(rel: str) -> str:
    if rel in STAGED:
        return STAGED[rel]
    p = ROOT / rel
    if not p.is_file():
        raise RuntimeError(f"Required repository file not found: {rel}")
    return p.read_text(encoding="utf-8")


def write(rel: str, content: str) -> None:
    # Stage everything in memory; the repo is touched only after all checks pass.
    STAGED[rel] = content


def commit_staged_files(backup_dir: Path) -> None:
    for rel, content in STAGED.items():
        target = ROOT / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists():
            try:
                if target.read_text(encoding="utf-8") == content:
                    continue
            except Exception:
                pass
            backup = backup_dir / rel
            backup.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(target, backup)
        target.write_text(content, encoding="utf-8", newline="\n")


def replace_once(source: str, old: str, new: str, label: str) -> str:
    count = source.count(old)
    if count != 1:
        raise RuntimeError(f"Expected exactly one match for {label}; found {count}.")
    return source.replace(old, new, 1)


REPLACEMENTS: dict[str, str] = {}

REPLACEMENTS["backend/app/core/security.py"] = r'''from datetime import datetime, timedelta, timezone
from typing import Any, Optional, Union

import bcrypt
from jose import JWTError, jwt

from app.core.config import settings

ALGORITHM = settings.jwt_algorithm or "HS256"


def _secret_key() -> str:
    key = (settings.jwt_secret or "").strip()
    if len(key) < 32:
        raise RuntimeError("SECRET_KEY must be configured with at least 32 characters.")
    return key


def create_access_token(
    subject: Union[str, Any],
    expires_delta: Optional[timedelta] = None,
    password_change_required: bool = False,
) -> str:
    expires_at = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.jwt_expiration_minutes)
    )
    payload = {
        "exp": expires_at,
        "iat": datetime.now(timezone.utc),
        "sub": str(subject),
        "token_type": "access",
        "password_change_required": bool(password_change_required),
    }
    return jwt.encode(payload, _secret_key(), algorithm=ALGORITHM)


def create_stream_feed_ticket(subject: Union[str, Any], camera_id: int) -> str:
    """Short-lived, camera-scoped token usable by an HTML img element."""
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(subject),
        "camera_id": int(camera_id),
        "token_type": "stream_feed",
        "iat": now,
        "exp": now + timedelta(seconds=90),
    }
    return jwt.encode(payload, _secret_key(), algorithm=ALGORITHM)


def verify_stream_feed_ticket(token: str, camera_id: int) -> bool:
    try:
        payload = jwt.decode(token, _secret_key(), algorithms=[ALGORITHM])
        return (
            payload.get("token_type") == "stream_feed"
            and int(payload.get("camera_id", -1)) == int(camera_id)
            and bool(payload.get("sub"))
        )
    except (JWTError, TypeError, ValueError, RuntimeError):
        return False


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if (
        not isinstance(plain_password, str)
        or not isinstance(hashed_password, str)
        or not plain_password
        or not hashed_password
    ):
        return False
    try:
        raw = plain_password.encode("utf-8")
        if len(raw) > 72:
            return False
        return bool(bcrypt.checkpw(raw, hashed_password.encode("utf-8")))
    except Exception:
        # Never fall back to plaintext or a fast, unsalted hash.
        return False


def get_password_hash(password: str) -> str:
    raw = password.encode("utf-8") if isinstance(password, str) else b""
    if not raw or len(raw) > 72:
        raise ValueError("Password must contain 1 to 72 UTF-8 bytes.")
    return bcrypt.hashpw(raw, bcrypt.gensalt(rounds=12)).decode("utf-8")
'''

REPLACEMENTS["backend/app/core/security_deps.py"] = r'''from typing import Any, Dict, Optional

from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt

from app.common.exceptions import ForbiddenException, UnauthorizedException
from app.core.config import settings
from app.core.security import ALGORITHM, _secret_key
from app.repositories.user_repository import UserRepository

oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl=f"{settings.api_v1_str}/auth/login",
    auto_error=False,
)


def _resolve_user(
    token: Optional[str],
    user_repo: UserRepository,
    *,
    allow_password_change: bool,
) -> Dict[str, Any]:
    if not token:
        raise UnauthorizedException("Authentication is required.")

    try:
        payload = jwt.decode(token, _secret_key(), algorithms=[ALGORITHM])
    except JWTError:
        raise UnauthorizedException("Invalid or expired authentication token.")

    if payload.get("token_type") != "access":
        raise UnauthorizedException("The supplied token cannot be used for API access.")

    username = payload.get("sub")
    if not username:
        raise UnauthorizedException("Invalid authentication token.")

    user = user_repo.find_by_username(str(username))
    if not user or not user.get("is_active", True):
        raise UnauthorizedException("User account is unavailable.")

    force_change = bool(user.get("must_change_password")) or bool(
        payload.get("password_change_required")
    )
    if force_change and not allow_password_change:
        raise ForbiddenException(
            "Your temporary password must be changed before using the Metro platform."
        )
    if allow_password_change and not bool(user.get("must_change_password")):
        raise ForbiddenException("There is no pending password change for this account.")
    return user


def get_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    user_repo: UserRepository = Depends(),
) -> Dict[str, Any]:
    return _resolve_user(token, user_repo, allow_password_change=False)


def get_current_user_for_password_change(
    token: Optional[str] = Depends(oauth2_scheme),
    user_repo: UserRepository = Depends(),
) -> Dict[str, Any]:
    """Allows only the password-change endpoint to accept a temporary-password JWT."""
    return _resolve_user(token, user_repo, allow_password_change=True)
'''

REPLACEMENTS["backend/app/core/camera_crypto.py"] = r'''import base64
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import settings

_PREFIX = "enc:v1:"
_AAD = b"metro-platform-camera-source:v1"


def _encryption_key() -> bytes:
    encoded = (settings.camera_config_encryption_key or "").strip()
    if not encoded:
        raise RuntimeError(
            "CAMERA_CONFIG_ENCRYPTION_KEY is missing. Configure a base64-encoded 32-byte key in Render."
        )
    try:
        key = base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4))
    except Exception as exc:
        raise RuntimeError("CAMERA_CONFIG_ENCRYPTION_KEY is not valid URL-safe base64.") from exc
    if len(key) != 32:
        raise RuntimeError("CAMERA_CONFIG_ENCRYPTION_KEY must decode to exactly 32 bytes.")
    return key


def encrypt_camera_source(source: str) -> str:
    value = str(source or "").strip()
    if not value:
        return ""
    if value.startswith(_PREFIX):
        return value
    nonce = os.urandom(12)
    encrypted = AESGCM(_encryption_key()).encrypt(nonce, value.encode("utf-8"), _AAD)
    payload = base64.urlsafe_b64encode(nonce + encrypted).decode("ascii").rstrip("=")
    return _PREFIX + payload


def decrypt_camera_source(stored_value: str) -> str:
    value = str(stored_value or "").strip()
    if not value:
        return ""
    # Existing rows are plaintext from the old schema. StreamService re-encrypts
    # them on the next successful configuration update/start.
    if not value.startswith(_PREFIX):
        return value
    payload = value[len(_PREFIX):]
    try:
        raw = base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))
        nonce, ciphertext = raw[:12], raw[12:]
        if len(nonce) != 12 or not ciphertext:
            raise ValueError("Malformed encrypted camera source")
        return AESGCM(_encryption_key()).decrypt(nonce, ciphertext, _AAD).decode("utf-8")
    except Exception as exc:
        raise RuntimeError("Stored camera source cannot be decrypted. Check the Render encryption key.") from exc
'''

REPLACEMENTS["backend/app/services/email_service.py"] = r'''import json
import logging
import urllib.error
import urllib.request

from app.core.config import settings

logger = logging.getLogger("metro_platform.email_service")
BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email"


def send_temporary_admin_password(recipient_email: str, temporary_password: str, expires_hours: int) -> None:
    api_key = (settings.brevo_api_key or "").strip()
    sender_email = (settings.brevo_sender_email or "").strip()
    sender_name = (settings.brevo_sender_name or "Metro Platform").strip()
    if not api_key or not sender_email:
        raise RuntimeError("Brevo is not configured. Set BREVO_API_KEY and BREVO_SENDER_EMAIL in Render.")

    # The temporary password is sent once by email. Only its bcrypt hash is stored in TiDB.
    safe_password = temporary_password.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    payload = {
        "sender": {"name": sender_name, "email": sender_email},
        "to": [{"email": recipient_email}],
        "subject": "Your Metro Platform administrator sign-in",
        "textContent": (
            "Your Metro Platform administrator account is ready.\n\n"
            f"Email: {recipient_email}\n"
            f"Temporary password: {temporary_password}\n\n"
            f"This temporary password expires in {expires_hours} hours. Sign in at your Metro dashboard "
            "and immediately choose a new permanent password. Do not forward this email."
        ),
        "htmlContent": (
            "<html><body style='font-family:Arial,sans-serif;color:#172033'>"
            "<h2>Metro Platform administrator access</h2>"
            "<p>Your first administrator sign-in has been created.</p>"
            f"<p><b>Email:</b> {recipient_email}</p>"
            f"<p><b>Temporary password:</b> <code>{safe_password}</code></p>"
            f"<p>This password expires in {expires_hours} hours. Sign in to the Metro dashboard "
            "and replace it immediately with a permanent password.</p>"
            "<p>Do not forward or share this message.</p></body></html>"
        ),
    }
    request = urllib.request.Request(
        BREVO_SEND_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "content-type": "application/json",
            "api-key": api_key,
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            if response.status not in (200, 201, 202):
                raise RuntimeError(f"Brevo returned HTTP {response.status}.")
    except urllib.error.HTTPError as exc:
        logger.error("Brevo rejected the administrator email (HTTP %s).", exc.code)
        raise RuntimeError(f"Brevo could not send the administrator email (HTTP {exc.code}).") from exc
    except urllib.error.URLError as exc:
        logger.error("Brevo email request failed: %s", exc.reason)
        raise RuntimeError("Could not connect to Brevo to send the administrator email.") from exc
    logger.info("Sent the initial administrator sign-in email to %s.", recipient_email)
'''

REPLACEMENTS["backend/app/dto/auth_dto.py"] = r'''from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class TokenDto(BaseModel):
    access_token: str
    token_type: str = "bearer"


class LoginRequest(BaseModel):
    email: Optional[str] = None
    username: Optional[str] = None
    password: str


class BootstrapAdminRequest(BaseModel):
    email: str


class ChangePasswordRequest(BaseModel):
    new_password: str = Field(min_length=12, max_length=72)


class RegisterUserRequest(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    username: Optional[str] = None
    email: str
    password: str
    phone_number: Optional[str] = None
    role: Optional[str] = "OPERATOR"


class UserDto(BaseModel):
    id: int
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    username: str
    email: str
    phone_number: Optional[str] = None
    role: str
    is_active: Optional[bool] = True
    must_change_password: bool = False
    created_at: Optional[datetime] = None


class AuthResponseDto(BaseModel):
    status: int = 200
    message: str = "Success"
    token: Optional[str] = None
    user: Optional[UserDto] = None
    password_change_required: bool = False
'''

REPLACEMENTS["backend/app/repositories/user_repository.py"] = r'''import hashlib
from typing import Any, Dict, List, Optional

from fastapi import Depends

from app.core.database import get_db


class UserRepository:
    def __init__(self, cursor: Any = Depends(get_db)):
        self.cursor = cursor
        self.is_mysql = bool(getattr(cursor, "_is_mysql", False))

    _USER_COLUMNS = """
        id, first_name, last_name, username, email, hashed_password,
        phone_number, role, is_active, must_change_password,
        password_expires_at, created_at
    """

    def find_all(self) -> List[Dict[str, Any]]:
        self.cursor.execute(
            "SELECT id, first_name, last_name, username, email, phone_number, role, "
            "is_active, must_change_password, created_at FROM users ORDER BY id ASC"
        )
        return self.cursor.fetchall()

    def find_by_id(self, user_id: int) -> Optional[Dict[str, Any]]:
        self.cursor.execute(f"SELECT {self._USER_COLUMNS} FROM users WHERE id = ?", (user_id,))
        return self.cursor.fetchone()

    def find_by_username(self, username: str) -> Optional[Dict[str, Any]]:
        self.cursor.execute(f"SELECT {self._USER_COLUMNS} FROM users WHERE username = ?", (username,))
        return self.cursor.fetchone()

    def find_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        self.cursor.execute(f"SELECT {self._USER_COLUMNS} FROM users WHERE email = ?", (email,))
        return self.cursor.fetchone()

    def find_by_identifier(self, identifier: str) -> Optional[Dict[str, Any]]:
        self.cursor.execute(
            f"SELECT {self._USER_COLUMNS} FROM users WHERE username = ? OR email = ?",
            (identifier, identifier),
        )
        return self.cursor.fetchone()

    def create(self, user_data: Dict[str, Any]) -> Dict[str, Any]:
        self.cursor.execute(
            "INSERT INTO users (first_name, last_name, username, email, password_hash, "
            "hashed_password, phone_number, role, is_active, must_change_password) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                user_data.get("first_name"), user_data.get("last_name"),
                user_data["username"], user_data["email"],
                user_data["hashed_password"], user_data["hashed_password"],
                user_data.get("phone_number"), user_data.get("role", "OPERATOR"),
                1 if user_data.get("is_active", True) else 0,
                1 if user_data.get("must_change_password", False) else 0,
            ),
        )
        return self.find_by_id(self.cursor.lastrowid)

    def count_active_admins(self) -> int:
        self.cursor.execute("SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN' AND is_active = 1")
        row = self.cursor.fetchone()
        return int(row["count"]) if row else 0

    def is_temporary_password_expired(self, user_id: int) -> bool:
        now_expr = "NOW()" if self.is_mysql else "datetime('now')"
        self.cursor.execute(
            f"SELECT CASE WHEN password_expires_at IS NOT NULL "
            f"AND password_expires_at < {now_expr} THEN 1 ELSE 0 END AS expired "
            "FROM users WHERE id = ?",
            (user_id,),
        )
        row = self.cursor.fetchone()
        return bool(row and row.get("expired"))

    def upsert_bootstrap_admin(
        self,
        email: str,
        password_hash: str,
        expires_hours: int,
    ) -> Dict[str, Any]:
        hours = max(1, min(int(expires_hours), 48))
        expiry_expr = (
            "DATE_ADD(NOW(), INTERVAL ? HOUR)"
            if self.is_mysql
            else "datetime('now', '+' || ? || ' hours')"
        )
        existing = self.find_by_email(email)
        if existing:
            self.cursor.execute(
                f"UPDATE users SET password_hash = ?, hashed_password = ?, role = 'ADMIN', "
                f"is_active = 1, must_change_password = 1, password_expires_at = {expiry_expr} WHERE id = ?",
                (password_hash, password_hash, hours, existing["id"]),
            )
            return self.find_by_id(existing["id"])

        username = email.split("@", 1)[0][:45] or "metro-admin"
        if self.find_by_username(username):
            digest = hashlib.sha256(email.encode("utf-8")).hexdigest()[:8]
            username = f"metro-admin-{digest}"
        self.cursor.execute(
            "INSERT INTO users (first_name, last_name, username, email, password_hash, "
            "hashed_password, role, is_active, must_change_password, password_expires_at) "
            f"VALUES (?, ?, ?, ?, ?, ?, 'ADMIN', 1, 1, {expiry_expr})",
            ("Metro", "Administrator", username, email, password_hash, password_hash, hours),
        )
        return self.find_by_id(self.cursor.lastrowid)

    def set_permanent_password(self, user_id: int, password_hash: str) -> Dict[str, Any]:
        self.cursor.execute(
            "UPDATE users SET password_hash = ?, hashed_password = ?, "
            "must_change_password = 0, password_expires_at = NULL WHERE id = ?",
            (password_hash, password_hash, user_id),
        )
        return self.find_by_id(user_id)

    def count(self) -> int:
        self.cursor.execute("SELECT COUNT(*) AS count FROM users")
        row = self.cursor.fetchone()
        return int(row["count"]) if row else 0
'''

REPLACEMENTS["backend/app/services/user_service.py"] = r'''import hmac
import logging
import secrets
from typing import Any, Dict, List, Optional

from fastapi import Depends

from app.common.exceptions import (
    AlreadyExistException, BadRequestException, ForbiddenException,
    NotFoundException, UnauthorizedException,
)
from app.core.config import settings
from app.core.security import create_access_token, get_password_hash, verify_password
from app.dto.auth_dto import AuthResponseDto, LoginRequest, UserDto
from app.repositories.user_repository import UserRepository
from app.services.email_service import send_temporary_admin_password

logger = logging.getLogger("metro_platform.user_service")


class UserService:
    def __init__(self, user_repo: UserRepository = Depends()):
        self.user_repo = user_repo

    @staticmethod
    def _validate_new_password(password: str) -> None:
        if len(password) < 12:
            raise BadRequestException("Use a permanent password with at least 12 characters.")
        if len(password.encode("utf-8")) > 72:
            raise BadRequestException("Password must not exceed 72 UTF-8 bytes.")

    def authenticate_user(self, login_data: LoginRequest) -> AuthResponseDto:
        identifier = (login_data.email or login_data.username or "").strip()
        if not identifier:
            raise BadRequestException("Email or username is required.")

        user = self.user_repo.find_by_identifier(identifier)
        if not user or not verify_password(login_data.password, user.get("hashed_password") or ""):
            raise UnauthorizedException("Invalid email/username or password.")
        if not user.get("is_active", True):
            raise ForbiddenException("User account is deactivated.")

        must_change = bool(user.get("must_change_password"))
        if must_change and self.user_repo.is_temporary_password_expired(user["id"]):
            raise ForbiddenException("Temporary password expired. Request a new administrator email.")

        token = create_access_token(
            subject=user["username"],
            password_change_required=must_change,
        )
        return AuthResponseDto(
            status=200,
            message="Logged in. Change the temporary password to continue." if must_change else "Logged in successfully.",
            token=token,
            user=UserDto.model_validate(user),
            password_change_required=must_change,
        )

    def bootstrap_admin(self, email: str, supplied_bootstrap_key: str) -> Dict[str, Any]:
        configured_email = (settings.initial_admin_email or "").strip().lower()
        expected_key = (settings.initial_admin_bootstrap_key or "").strip()
        if not configured_email or not expected_key:
            raise RuntimeError("Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_BOOTSTRAP_KEY in Render before bootstrapping.")
        if not hmac.compare_digest((email or "").strip().lower(), configured_email):
            raise UnauthorizedException("This email is not authorized for initial administrator setup.")
        if not supplied_bootstrap_key or not hmac.compare_digest(supplied_bootstrap_key, expected_key):
            raise UnauthorizedException("Invalid initial administrator setup key.")

        existing = self.user_repo.find_by_email(configured_email)
        active_admins = self.user_repo.count_active_admins()
        if active_admins and not (
            existing
            and existing.get("role") == "ADMIN"
            and bool(existing.get("must_change_password"))
        ):
            raise AlreadyExistException("An active administrator is already configured.")

        hours = max(1, min(int(settings.initial_admin_temp_password_hours), 48))
        temporary_password = secrets.token_urlsafe(24)
        password_hash = get_password_hash(temporary_password)

        # The repository cursor is transaction-scoped. If Brevo fails, raising here
        # causes the request transaction to roll back instead of leaving an unknown password.
        self.user_repo.upsert_bootstrap_admin(configured_email, password_hash, hours)
        send_temporary_admin_password(configured_email, temporary_password, hours)

        return {
            "status": 202,
            "message": "A temporary administrator password has been sent to the configured email address.",
            "expires_in_hours": hours,
        }

    def change_password(self, user_id: int, new_password: str) -> AuthResponseDto:
        self._validate_new_password(new_password)
        user = self.user_repo.find_by_id(user_id)
        if not user or not user.get("is_active", True):
            raise NotFoundException("User account not found.")
        if not user.get("must_change_password"):
            raise ForbiddenException("This account does not require a temporary-password change.")

        updated = self.user_repo.set_permanent_password(user_id, get_password_hash(new_password))
        token = create_access_token(subject=updated["username"], password_change_required=False)
        return AuthResponseDto(
            status=200,
            message="Permanent password saved. You are now signed in.",
            token=token,
            user=UserDto.model_validate(updated),
            password_change_required=False,
        )

    def get_user_profile(self, user_id: int) -> Optional[UserDto]:
        user = self.user_repo.find_by_id(user_id)
        if not user:
            raise NotFoundException("User not found.")
        return UserDto.model_validate(user)

    def get_all_users(self) -> List[UserDto]:
        return [UserDto.model_validate(user) for user in self.user_repo.find_all()]
'''

REPLACEMENTS["backend/app/controllers/auth_controller.py"] = r'''from typing import Any, Dict, List

from fastapi import APIRouter, Depends, Header, status

from app.common.exceptions import ForbiddenException
from app.core.security_deps import get_current_user, get_current_user_for_password_change
from app.dto.auth_dto import (
    AuthResponseDto, BootstrapAdminRequest, ChangePasswordRequest, LoginRequest, UserDto,
)
from app.services.user_service import UserService

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login", response_model=AuthResponseDto, status_code=status.HTTP_200_OK)
def login(login_data: LoginRequest, user_service: UserService = Depends()):
    return user_service.authenticate_user(login_data)


@router.post("/bootstrap-admin", status_code=status.HTTP_202_ACCEPTED)
def bootstrap_admin(
    request: BootstrapAdminRequest,
    x_admin_bootstrap_key: str = Header(default="", alias="X-Admin-Bootstrap-Key"),
    user_service: UserService = Depends(),
):
    """One-time setup protected by a Render-only bootstrap key and allow-listed email."""
    return user_service.bootstrap_admin(request.email, x_admin_bootstrap_key)


@router.post("/change-password", response_model=AuthResponseDto, status_code=status.HTTP_200_OK)
def change_temporary_password(
    request: ChangePasswordRequest,
    current_user: Dict[str, Any] = Depends(get_current_user_for_password_change),
    user_service: UserService = Depends(),
):
    return user_service.change_password(current_user["id"], request.new_password)


@router.post("/register", status_code=status.HTTP_403_FORBIDDEN)
def register_disabled():
    raise ForbiddenException("Public registration is disabled. Ask the Metro administrator to provision an account.")


@router.get("/profile", response_model=AuthResponseDto, status_code=status.HTTP_200_OK)
def get_profile(current_user: Dict[str, Any] = Depends(get_current_user)):
    return AuthResponseDto(
        status=200,
        message="Profile retrieved successfully.",
        user=UserDto.model_validate(current_user),
    )


@router.get("/me", response_model=UserDto, status_code=status.HTTP_200_OK)
def read_user_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    return UserDto.model_validate(current_user)


@router.get("/users/all", response_model=List[UserDto])
def get_all_users(
    user_service: UserService = Depends(),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    if current_user.get("role") != "ADMIN":
        raise ForbiddenException("Administrator permission is required.")
    return user_service.get_all_users()
'''

REPLACEMENTS["backend/app/services/stream_service.py"] = r'''import ipaddress
import logging
import threading
from typing import Any, Dict, Optional
from urllib.parse import urlsplit

from app.core.camera_crypto import decrypt_camera_source, encrypt_camera_source
from app.core.config import settings
from app.core.database import get_db_connection
from app.vision.vision_pipeline import VisionPipeline

logger = logging.getLogger("metro_platform.stream_service")

_BLOCKED_METADATA_HOSTS = {
    "169.254.169.254",
    "metadata.google.internal",
    "metadata.goog",
}


class StreamService:
    def __init__(self):
        self._active_pipelines: Dict[int, VisionPipeline] = {}
        self._preloaded_models: Optional[Dict[str, Any]] = None
        self._camera_locks: Dict[int, threading.Lock] = {}
        self._locks_guard = threading.Lock()

    def _get_camera_lock(self, camera_id: int) -> threading.Lock:
        with self._locks_guard:
            lock = self._camera_locks.get(camera_id)
            if lock is None:
                lock = threading.Lock()
                self._camera_locks[camera_id] = lock
            return lock

    def set_models(self, models: Dict[str, Any]) -> None:
        self._preloaded_models = models

    def get_pipeline(self, camera_id: int) -> Optional[VisionPipeline]:
        return self._active_pipelines.get(camera_id)

    def is_streaming(self, camera_id: int) -> bool:
        pipeline = self._active_pipelines.get(camera_id)
        return bool(pipeline and pipeline.is_running and pipeline.latest_frame is not None)

    @staticmethod
    def _validate_source(source: str) -> None:
        value = str(source).strip()
        if value.isdigit():
            return
        parsed = urlsplit(value)
        if parsed.scheme not in ("http", "https", "rtsp", "rtsps") or not parsed.hostname:
            raise ValueError("Use a full HTTP(S) MJPEG/tunnel URL or an RTSP(S) URL.")
        host = parsed.hostname.strip("[]").lower()
        if host in _BLOCKED_METADATA_HOSTS:
            raise ValueError("Cloud metadata hosts cannot be used as camera sources.")
        try:
            ip = ipaddress.ip_address(host)
        except ValueError:
            ip = None
        if ip is not None and (
            ip.is_unspecified
            or str(ip) == "169.254.169.254"
            or (
                isinstance(ip, ipaddress.IPv6Address)
                and ip.ipv4_mapped is not None
                and str(ip.ipv4_mapped) == "169.254.169.254"
            )
        ):
            raise ValueError("This IP address cannot be used as a camera source.")
        is_private_host = host in ("localhost", "localhost.localdomain") or (
            ip is not None and (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved)
        )
        if is_private_host and not settings.allow_private_camera_sources:
            raise ValueError(
                "This backend is deployed in the cloud and cannot reach a phone's private LAN IP. "
                "Run cloudflared on a device on the phone's Wi-Fi and enter its public HTTPS tunnel URL."
            )

    def start_stream(self, camera_id: int, camera_url: Optional[str] = None) -> VisionPipeline:
        if not self._preloaded_models:
            raise RuntimeError("Vision models are not loaded. Check Render startup logs and Hugging Face settings.")
        with self._get_camera_lock(camera_id):
            if camera_id in self._active_pipelines:
                self._stop_stream_locked(camera_id)

            with get_db_connection() as conn:
                cur = conn.cursor()
                cur.execute("SELECT id, name, camera_url, zone_id FROM cameras WHERE id = ?", (camera_id,))
                camera = cur.fetchone()

                if not camera:
                    source = (camera_url or settings.camera_default_url or "").strip()
                    if not source:
                        raise ValueError("No source URL is configured. Enter the camera/tunnel URL and click Connect.")
                    zone_id = 1
                    cur.execute(
                        "INSERT INTO cameras (id, camera_id, name, camera_url, zone_id, is_streaming, status) "
                        "VALUES (?, ?, ?, ?, ?, 0, 'connecting')",
                        (camera_id, f"CAM-{camera_id:02d}", f"IP Cam #{camera_id}", encrypt_camera_source(source), zone_id),
                    )
                else:
                    stored_source = camera.get("camera_url") or ""
                    source = (camera_url or "").strip() or decrypt_camera_source(stored_source) or settings.camera_default_url.strip()
                    if not source:
                        raise ValueError("No camera source is saved. Enter a camera/tunnel URL and click Connect.")
                    zone_id = camera.get("zone_id", 1) or 1
                    # Re-encrypt legacy plaintext rows and any updated source before persisting.
                    cur.execute(
                        "UPDATE cameras SET camera_url = ?, is_streaming = 0, status = 'connecting' WHERE id = ?",
                        (encrypt_camera_source(source), camera_id),
                    )

                self._validate_source(source)
                area_sq_m = 50.0
                try:
                    cur.execute("SELECT area_sq_meters FROM zones WHERE id = ?", (zone_id,))
                    zone = cur.fetchone()
                    if zone and zone.get("area_sq_meters"):
                        area_sq_m = float(zone["area_sq_meters"])
                except Exception:
                    logger.warning("Could not read zone area for camera #%d; using 50 m².", camera_id)

            pipeline = VisionPipeline(
                camera_id=camera_id,
                camera_url=source,
                zone_id=zone_id,
                area_sq_meters=area_sq_m,
                preloaded_models=self._preloaded_models,
            )
            pipeline.start()
            timeout = max(5, min(int(settings.stream_start_timeout_seconds), 60))
            if not pipeline.wait_for_first_frame(timeout):
                error = pipeline.last_error or "No video frame was received."
                pipeline.stop()
                with get_db_connection() as conn:
                    cur = conn.cursor()
                    cur.execute("UPDATE cameras SET is_streaming = 0, status = 'offline' WHERE id = ?", (camera_id,))
                logger.warning("Camera #%d did not deliver a frame before timeout: %s", camera_id, error)
                raise ValueError(
                    f"The source did not deliver a video frame within {timeout} seconds. {error} "
                    "Check that the phone's camera server is running and that the tunnel URL ends in the correct stream path."
                )

            self._active_pipelines[camera_id] = pipeline
            with get_db_connection() as conn:
                cur = conn.cursor()
                cur.execute("UPDATE cameras SET is_streaming = 1, status = 'online' WHERE id = ?", (camera_id,))
            logger.info("Camera #%d delivered its first frame; vision pipeline is running.", camera_id)
            return pipeline

    def _stop_stream_locked(self, camera_id: int) -> None:
        pipeline = self._active_pipelines.pop(camera_id, None)
        if pipeline:
            pipeline.stop()
        with get_db_connection() as conn:
            cur = conn.cursor()
            cur.execute("UPDATE cameras SET is_streaming = 0, status = 'offline' WHERE id = ?", (camera_id,))
            cur.execute("DELETE FROM fall_tracks WHERE camera_id = ?", (camera_id,))
        logger.info("Stopped camera #%d and cleared its active track state.", camera_id)

    def stop_stream(self, camera_id: int) -> None:
        with self._get_camera_lock(camera_id):
            self._stop_stream_locked(camera_id)

    def stop_all_streams(self) -> None:
        logger.info("Stopping %d active camera streams.", len(self._active_pipelines))
        for camera_id in list(self._active_pipelines):
            try:
                self.stop_stream(camera_id)
            except Exception as exc:
                logger.error("Could not stop camera #%d cleanly: %s", camera_id, exc)
        self._active_pipelines.clear()


stream_service = StreamService()
'''

REPLACEMENTS["backend/app/controllers/stream_controller.py"] = r'''import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.core.security import create_stream_feed_ticket, verify_stream_feed_ticket
from app.core.security_deps import get_current_user
from app.services.stream_service import stream_service

logger = logging.getLogger("metro_platform.stream_controller")
router = APIRouter(prefix="/streams", tags=["Streams"])


class StartStreamRequest(BaseModel):
    camera_url: Optional[str] = None


@router.post("/{camera_id}/start", status_code=status.HTTP_200_OK)
def start_camera_stream(
    camera_id: int,
    req: Optional[StartStreamRequest] = None,
    _current_user=Depends(get_current_user),
):
    try:
        pipeline = stream_service.start_stream(
            camera_id=camera_id,
            camera_url=req.camera_url if req else None,
        )
        return {
            "success": True,
            "message": "Camera delivered a frame and the vision pipeline is running.",
            "camera_id": camera_id,
            "source_configured": True,
            "first_frame_received": pipeline.latest_frame is not None,
        }
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except RuntimeError as exc:
        logger.error("Stream startup configuration error for camera #%d: %s", camera_id, exc)
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc))
    except Exception as exc:
        logger.exception("Failed to start camera #%d.", camera_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to start the camera pipeline. Check the backend logs and /model-status.",
        ) from exc


@router.post("/{camera_id}/stop", status_code=status.HTTP_200_OK)
def stop_camera_stream(camera_id: int, _current_user=Depends(get_current_user)):
    try:
        stream_service.stop_stream(camera_id)
        return {"success": True, "message": "Stream stopped.", "camera_id": camera_id}
    except Exception as exc:
        logger.exception("Failed to stop camera #%d.", camera_id)
        raise HTTPException(status_code=500, detail="Unable to stop this stream.") from exc


@router.post("/{camera_id}/feed-ticket", status_code=status.HTTP_200_OK)
def issue_feed_ticket(camera_id: int, current_user=Depends(get_current_user)):
    if not stream_service.is_streaming(camera_id):
        raise HTTPException(status_code=409, detail="This camera is not streaming. Connect the source first.")
    ticket = create_stream_feed_ticket(current_user["username"], camera_id)
    return {"ticket": ticket, "expires_in_seconds": 90}


@router.get("/{camera_id}/feed")
async def get_camera_feed(camera_id: int, ticket: str = Query(..., min_length=20)):
    if not verify_stream_feed_ticket(ticket, camera_id):
        raise HTTPException(status_code=401, detail="The live-feed ticket is invalid or expired. Reconnect the feed.")
    pipeline = stream_service.get_pipeline(camera_id)
    if not pipeline or not pipeline.is_running:
        raise HTTPException(status_code=404, detail="Camera stream is not running.")
    return StreamingResponse(
        pipeline.generate_mjpeg_frames(),
        media_type="multipart/x-mixed-replace; boundary=frame",
        headers={"Cache-Control": "no-store, no-cache, must-revalidate", "Pragma": "no-cache"},
    )
'''

# Additional complete replacements.
REPLACEMENTS["frontend/src/api/authApi.js"] = r'''import { baseApi } from './baseApi';

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation({
      query: (credentials) => ({ url: '/auth/login', method: 'POST', body: credentials }),
      invalidatesTags: ['User'],
    }),
    bootstrapAdmin: builder.mutation({
      query: ({ email, bootstrapKey }) => ({
        url: '/auth/bootstrap-admin',
        method: 'POST',
        body: { email },
        headers: { 'X-Admin-Bootstrap-Key': bootstrapKey },
      }),
    }),
    changePassword: builder.mutation({
      query: ({ newPassword }) => ({
        url: '/auth/change-password',
        method: 'POST',
        body: { new_password: newPassword },
      }),
      invalidatesTags: ['User'],
    }),
    getProfile: builder.query({
      query: () => '/auth/profile',
      providesTags: ['User'],
    }),
  }),
});

export const {
  useLoginMutation,
  useBootstrapAdminMutation,
  useChangePasswordMutation,
  useGetProfileQuery,
} = authApi;
'''

REPLACEMENTS["frontend/src/api/streamApi.js"] = r'''import { baseApi } from './baseApi';

export const streamApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    startStream: builder.mutation({
      query: ({ cameraId, cameraUrl }) => ({
        url: `/streams/${cameraId}/start`,
        method: 'POST',
        body: { camera_url: cameraUrl },
      }),
      invalidatesTags: (result, error, { cameraId }) => [
        { type: 'Camera', id: cameraId },
        { type: 'Camera', id: 'LIST' },
      ],
    }),
    stopStream: builder.mutation({
      query: (cameraId) => ({ url: `/streams/${cameraId}/stop`, method: 'POST' }),
      invalidatesTags: (result, error, cameraId) => [
        { type: 'Camera', id: cameraId },
        { type: 'Camera', id: 'LIST' },
      ],
    }),
    createFeedTicket: builder.mutation({
      query: ({ cameraId }) => ({
        url: `/streams/${cameraId}/feed-ticket`,
        method: 'POST',
      }),
    }),
    getLiveTelemetry: builder.query({
      query: (cameraId) => `/telemetry/${cameraId}/live`,
      providesTags: (result, error, cameraId) => [{ type: 'Metric', id: `TELEMETRY_${cameraId}` }],
    }),
    getTelemetryHistory: builder.query({
      query: ({ cameraId, limit = 50 }) => `/telemetry/${cameraId}/history?limit=${limit}`,
      providesTags: (result, error, { cameraId }) => [{ type: 'Metric', id: `HISTORY_${cameraId}` }],
    }),
  }),
});

export const {
  useStartStreamMutation,
  useStopStreamMutation,
  useCreateFeedTicketMutation,
  useGetLiveTelemetryQuery,
  useGetTelemetryHistoryQuery,
} = streamApi;
'''

REPLACEMENTS["frontend/src/pages/Login.tsx"] = r'''import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  useLoginMutation,
  useBootstrapAdminMutation,
  useChangePasswordMutation,
} from "../api/authApi";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { setCredentials, logout } from "../slices/authSlice";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { API_BASE_URL } from "../utils/constants";

type AuthMode = "signin" | "bootstrap" | "change";

function formatAuthError(err: any, fallback: string): string {
  if (err?.status === "FETCH_ERROR") {
    return `Cannot reach backend server (${API_BASE_URL}). Check the Render service and API URL.`;
  }
  if (err?.data?.detail) return String(err.data.detail);
  if (err?.data?.message) return String(err.data.message);
  if (typeof err?.data === "string" && err.data.trim()) return err.data;
  return fallback;
}

export interface LoginProps {
  className?: string;
}

export default function Login({ className = "" }: LoginProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const storedUser = useAppSelector((state) => state.auth.user);

  const [authMode, setAuthMode] = useState<AuthMode>(
    storedUser?.must_change_password ? "change" : "signin"
  );
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [bootstrapEmail, setBootstrapEmail] = useState("");
  const [bootstrapKey, setBootstrapKey] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [login, { isLoading: isLoginLoading }] = useLoginMutation();
  const [bootstrapAdmin, { isLoading: isBootstrapLoading }] = useBootstrapAdminMutation();
  const [changePassword, { isLoading: isPasswordChangeLoading }] = useChangePasswordMutation();
  const isSubmitting = isLoginLoading || isBootstrapLoading || isPasswordChangeLoading;
  const from = (location.state as any)?.from?.pathname || "/";

  React.useEffect(() => {
    if (!storedUser && authMode === "change") {
      setAuthMode("signin");
    }
  }, [storedUser, authMode]);

  React.useEffect(() => {
    if (isAuthenticated && authMode !== "change" && !storedUser?.must_change_password) {
      navigate(from, { replace: true });
    }
  }, [isAuthenticated, authMode, storedUser, navigate, from]);

  const handleLoginSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      setErrorMessage("Enter your email/username and temporary or permanent password.");
      return;
    }
    try {
      const payload = trimmed.includes("@")
        ? { email: trimmed, password }
        : { username: trimmed, password };
      const result = await login(payload).unwrap();
      if (!result?.token || !result?.user) {
        setErrorMessage(result?.message || "Sign-in failed. Check your credentials.");
        return;
      }
      dispatch(setCredentials({ token: result.token, user: result.user }));
      if (result.password_change_required || result.user.must_change_password) {
        setAuthMode("change");
        setPassword("");
        setSuccessMessage("Temporary password verified. Set a permanent password to unlock the platform.");
        return;
      }
      navigate(from, { replace: true });
    } catch (err: any) {
      setErrorMessage(formatAuthError(err, "Authentication failed. Check your credentials."));
    }
  };

  const handleBootstrapSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (!bootstrapEmail.trim() || !bootstrapKey.trim()) {
      setErrorMessage("Enter the authorized administrator email and the one-time bootstrap key.");
      return;
    }
    try {
      await bootstrapAdmin({ email: bootstrapEmail.trim(), bootstrapKey: bootstrapKey.trim() }).unwrap();
      setIdentifier(bootstrapEmail.trim());
      setPassword("");
      setBootstrapKey("");
      setAuthMode("signin");
      setSuccessMessage("A temporary administrator password has been emailed. It expires within the configured period.");
    } catch (err: any) {
      setErrorMessage(formatAuthError(err, "Could not send the administrator sign-in email."));
    }
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    if (newPassword.length < 12) {
      setErrorMessage("Choose a permanent password with at least 12 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("The new passwords do not match.");
      return;
    }
    try {
      const result = await changePassword({ newPassword }).unwrap();
      if (!result?.token || !result?.user) {
        setErrorMessage("The password was changed, but the server did not return a new session. Sign in again.");
        return;
      }
      dispatch(setCredentials({ token: result.token, user: result.user }));
      navigate(from, { replace: true });
    } catch (err: any) {
      setErrorMessage(formatAuthError(err, "Could not update the password."));
    }
  };

  const switchMode = (mode: AuthMode) => {
    setAuthMode(mode);
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  return (
    <div className={`min-h-[85vh] flex items-center justify-center py-10 px-4 sm:px-6 lg:px-8 ${className}`}>
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center mb-4 p-2.5">
            <img src="/metro_safety_icon.svg" alt="Metro Safety" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
            Metro <span className="text-blue-400">Safety</span>
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-slate-400">Station Operations Console & Safety Intelligence</p>
        </div>

        <div className="rounded-3xl bg-[#0F172A]/85 border border-white/10 p-6 sm:p-8">
          {authMode !== "change" && (
            <div className="flex rounded-2xl bg-slate-900/90 p-1 mb-6 border border-white/5">
              <button type="button" onClick={() => switchMode("signin")} className={`flex-1 py-2 text-xs font-semibold rounded-xl ${authMode === "signin" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
                <CustomIcon name="user" size={14} /> <span className="ml-1">Sign In</span>
              </button>
              <button type="button" onClick={() => switchMode("bootstrap")} className={`flex-1 py-2 text-xs font-semibold rounded-xl ${authMode === "bootstrap" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"}`}>
                <CustomIcon name="mail" size={14} /> <span className="ml-1">First-time Admin</span>
              </button>
            </div>
          )}

          {errorMessage && <div role="alert" className="mb-5 rounded-xl bg-red-950/70 border border-red-500/40 p-3.5 text-xs text-red-200">{errorMessage}</div>}
          {successMessage && <div role="status" className="mb-5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 p-3.5 text-xs text-emerald-200">{successMessage}</div>}

          {authMode === "signin" && (
            <form className="space-y-4" onSubmit={handleLoginSubmit}>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">Email or Username</label>
                <input type="text" autoComplete="username" required value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="admin@example.com" className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">Password</label>
                <div className="flex rounded-xl bg-slate-900/80 border border-white/10 focus-within:border-blue-500">
                  <input type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password from your email" className="w-full px-3.5 py-2.5 bg-transparent text-sm text-white focus:outline-none" />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} className="px-3 text-slate-400" aria-label={showPassword ? "Hide password" : "Show password"}><CustomIcon name={showPassword ? "eye_off" : "eye"} size={16} /></button>
                </div>
              </div>
              <CustomButton type="submit" variant="primary" size="md" className="w-full justify-center" loading={isSubmitting}>Sign In to Console</CustomButton>
            </form>
          )}

          {authMode === "bootstrap" && (
            <form className="space-y-4" onSubmit={handleBootstrapSubmit}>
              <p className="text-xs text-slate-400">This creates the first administrator account only. The temporary password is generated on the backend, stored as a bcrypt hash in TiDB, and delivered through Brevo. The bootstrap key must be supplied by the deployment owner.</p>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">Authorized Administrator Email</label>
                <input type="email" required value={bootstrapEmail} onChange={(e) => setBootstrapEmail(e.target.value)} placeholder="admin@yourdomain.com" className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">One-time Bootstrap Key</label>
                <input type="password" autoComplete="off" required value={bootstrapKey} onChange={(e) => setBootstrapKey(e.target.value)} placeholder="Paste the key configured in Render" className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <CustomButton type="submit" variant="primary" size="md" className="w-full justify-center" loading={isSubmitting}>Generate & Email Temporary Password</CustomButton>
            </form>
          )}

          {authMode === "change" && (
            <form className="space-y-4" onSubmit={handleChangePassword}>
              <div>
                <h2 className="text-lg font-bold text-white">Set a Permanent Password</h2>
                <p className="mt-1 text-xs text-slate-400">The temporary password is restricted to this step. Choose a unique password with at least 12 characters.</p>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">New Password</label>
                <input type="password" autoComplete="new-password" minLength={12} maxLength={72} required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-300">Confirm New Password</label>
                <input type="password" autoComplete="new-password" minLength={12} maxLength={72} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900/80 border border-white/10 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <CustomButton type="submit" variant="primary" size="md" className="w-full justify-center" loading={isSubmitting}>Save Password & Continue</CustomButton>
              <button
                type="button"
                onClick={() => {
                  dispatch(logout());
                  setNewPassword("");
                  setConfirmPassword("");
                  setErrorMessage(null);
                  setSuccessMessage(null);
                  setAuthMode("signin");
                }}
                className="w-full py-2 text-xs font-medium text-slate-400 hover:text-white transition-colors"
              >
                Sign out / Switch account
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
'''


def patch_config() -> None:
    rel = "backend/app/core/config.py"
    src = read(rel)
    replacements = [
        ('default="mysql://root:Rcc#121@127.0.0.1:3306/metro_safety",', 'default="",', "remove embedded DB URL"),
        ('default="Rcc#121",', 'default="",', "remove embedded DB password"),
        ('default="metro-platform-super-secure-production-jwt-secret-key-2026-xyz",', 'default="",', "remove embedded JWT key"),
        (
            'default="127.0.0.1",\n        validation_alias=AliasChoices("DB_HOST", "TIDB_HOST", "db.host")',
            'default="",\n        validation_alias=AliasChoices("DB_HOST", "TIDB_HOST", "db.host")',
            "remove default DB host",
        ),
        (
            'default="root",\n        validation_alias=AliasChoices("DB_USER", "TIDB_USER", "db.user")',
            'default="",\n        validation_alias=AliasChoices("DB_USER", "TIDB_USER", "db.user")',
            "remove default DB user",
        ),
    ]
    for old, new, label in replacements:
        if old in src:
            src = replace_once(src, old, new, label)

    stream_auth_block = (
        '    stream_auth_password: str = Field(\n'
        '        default="",\n'
        '        validation_alias=AliasChoices("STREAM_AUTH_PASSWORD", "stream.auth.password")\n'
        '    )\n'
    )
    if stream_auth_block in src:
        src = src.replace(stream_auth_block, "", 1)
    elif "stream_auth_password" in src:
        src = re.sub(
            r'\n[ \t]*stream_auth_password:\s*str\s*=\s*Field\(\s*.*?\n[ \t]*\)\n',
            '\n',
            src,
            count=1,
            flags=re.S,
        )

    if "db_allow_sqlite_fallback" not in src:
        src = replace_once(src, '    db_tls_ca: str = Field(\n        default="",\n        validation_alias=AliasChoices("DB_TLS_CA", "db.tls_ca")\n    )', '''    db_tls_ca: str = Field(
        default="",
        validation_alias=AliasChoices("DB_TLS_CA", "db.tls_ca")
    )
    db_allow_sqlite_fallback: bool = Field(
        default=True,
        validation_alias=AliasChoices("DB_ALLOW_SQLITE_FALLBACK", "db.allow_sqlite_fallback")
    )

    # Live camera access and storage protection
    camera_config_encryption_key: str = Field(
        default="",
        validation_alias=AliasChoices("CAMERA_CONFIG_ENCRYPTION_KEY", "camera.config_encryption_key")
    )
    allow_private_camera_sources: bool = Field(
        default=False,
        validation_alias=AliasChoices("ALLOW_PRIVATE_CAMERA_SOURCES", "camera.allow_private_sources")
    )
    stream_start_timeout_seconds: int = Field(
        default=25,
        validation_alias=AliasChoices("STREAM_START_TIMEOUT_SECONDS", "camera.start_timeout_seconds")
    )
    cf_access_client_id: str = Field(
        default="",
        validation_alias=AliasChoices("CF_ACCESS_CLIENT_ID", "cloudflare.access_client_id")
    )
    cf_access_client_secret: str = Field(
        default="",
        validation_alias=AliasChoices("CF_ACCESS_CLIENT_SECRET", "cloudflare.access_client_secret")
    )

    # Initial administrator delivery through Brevo
    brevo_api_key: str = Field(
        default="",
        validation_alias=AliasChoices("BREVO_API_KEY", "brevo.api_key")
    )
    brevo_sender_email: str = Field(
        default="",
        validation_alias=AliasChoices("BREVO_SENDER_EMAIL", "brevo.sender_email")
    )
    brevo_sender_name: str = Field(
        default="Metro Platform",
        validation_alias=AliasChoices("BREVO_SENDER_NAME", "brevo.sender_name")
    )
    initial_admin_email: str = Field(
        default="",
        validation_alias=AliasChoices("INITIAL_ADMIN_EMAIL", "auth.initial_admin_email")
    )
    initial_admin_bootstrap_key: str = Field(
        default="",
        validation_alias=AliasChoices("INITIAL_ADMIN_BOOTSTRAP_KEY", "auth.initial_admin_bootstrap_key")
    )
    initial_admin_temp_password_hours: int = Field(
        default=24,
        validation_alias=AliasChoices("INITIAL_ADMIN_TEMP_PASSWORD_HOURS", "auth.initial_admin_temp_password_hours")
    )''', "add deployment security settings")
    write(rel, src)


def patch_main() -> None:
    rel = "backend/main.py"
    src = read(rel)
    if "clear_all_stream_data" in src:
        src = src.replace(
            "from app.core.database import init_db, get_db_connection, clear_all_stream_data, close_db_pool, get_pool_stats",
            "from app.core.database import init_db, get_db_connection, close_db_pool, get_pool_stats",
        )
    for unused_import in (
        "from app.core.security import get_password_hash\n",
        "from app.repositories.user_repository import UserRepository\n",
        "from app.repositories.zone_repository import ZoneRepository\n",
        "from app.repositories.camera_repository import CameraRepository\n",
        "from app.repositories.alert_repository import AlertRepository\n",
    ):
        src = src.replace(unused_import, "")

    new_seed = r'''def seed_initial_data():
    """Initialize schema and non-destructive baseline rows; never reset cloud data."""
    init_db()
    with get_db_connection() as conn:
        cursor = conn.cursor()
        is_mysql = bool(getattr(conn, "_is_mysql", False))

        # Backward-compatible migration for existing TiDB/SQLite databases.
        for statement in (
            "ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE users ADD COLUMN password_expires_at TIMESTAMP NULL",
        ):
            try:
                cursor.execute(statement)
            except Exception as exc:
                message = str(exc).lower()
                if "duplicate column" not in message and "1060" not in message:
                    raise
        if is_mysql:
            # Coalesce legacy NULL values before enforcing NOT NULL + TEXT for AES-GCM ciphertext.
            cursor.execute("UPDATE cameras SET camera_url = '' WHERE camera_url IS NULL")
            cursor.execute("UPDATE crowd_density SET camera_url = '' WHERE camera_url IS NULL")
            cursor.execute("ALTER TABLE cameras MODIFY COLUMN camera_url TEXT NOT NULL")
            cursor.execute("ALTER TABLE crowd_density MODIFY COLUMN camera_url TEXT NOT NULL")

        # Retire the old public default account. It must never remain usable.
        cursor.execute(
            "UPDATE users SET is_active = 0 WHERE username = 'admin' "
            "AND email = 'admin@metrosafety.internal'"
        )
        # Pipelines are in-process and do not survive a Render restart.
        cursor.execute("UPDATE cameras SET is_streaming = 0, status = 'offline'")

        configured_name = settings.camera_default_name
        configured_capacity = settings.camera_default_capacity
        warning = int(configured_capacity * 0.70)
        critical = int(configured_capacity * 0.90)

        cursor.execute("SELECT id FROM zones WHERE id = 1")
        if not cursor.fetchone():
            cursor.execute(
                "INSERT INTO zones (id, name, code, capacity, warning_threshold, "
                "critical_threshold, current_occupancy, density_level, area_sq_meters) "
                "VALUES (1, ?, 'CAM-01', ?, ?, ?, 0, 'normal', 50.0)",
                (configured_name, configured_capacity, warning, critical),
            )

        cursor.execute("SELECT id FROM cameras WHERE id = 1")
        if not cursor.fetchone():
            cursor.execute(
                "INSERT INTO cameras (id, camera_id, name, camera_url, zone_id, is_streaming, fps, status) "
                "VALUES (1, 'CAM-01', ?, '', 1, 0, 25.0, 'offline')",
                (configured_name,),
            )
        else:
            # Preserve configured source URLs and all additional camera records.
            cursor.execute(
                "UPDATE cameras SET is_streaming = 0, status = 'offline' WHERE id = 1"
            )

'''
    pattern = re.compile(r"def seed_initial_data\(\):.*?(?=\n\n@asynccontextmanager)", re.S)
    src, n = pattern.subn(new_seed.rstrip(), src, count=1)
    if n != 1:
        raise RuntimeError("Could not replace seed_initial_data() safely.")
    # Ensure we never start with a known JWT fallback secret.
    if 'SECRET_KEY must be configured in Render' not in src:
        src = replace_once(
            src,
            '    logger.info("Starting %s v%s...", settings.app_name, settings.app_version)\n',
            '    if not settings.jwt_secret or len(settings.jwt_secret) < 32:\n'
            '        raise RuntimeError("SECRET_KEY must be configured in Render (minimum 32 characters).")\n'
            '    logger.info("Starting %s v%s...", settings.app_name, settings.app_version)\n',
            "require configured JWT key at startup",
        )
    if '"X-Admin-Bootstrap-Key"' not in src:
        src = replace_once(
            src,
            'allow_headers=["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"],',
            'allow_headers=["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With", "X-Admin-Bootstrap-Key"],',
            "allow bootstrap header through CORS",
        )
    src = src.replace(
        'logger.info("Vision pipeline auto-started on backend for Camera #1 (source: %s)", pipeline.camera_url)',
        'logger.info("Vision pipeline auto-started on backend for Camera #1.")',
    )
    write(rel, src)


def patch_database() -> None:
    rel = "backend/app/core/database.py"
    src = read(rel)
    if "db_allow_sqlite_fallback" not in src:
        old = '        except Exception as e:\n            logger.warning("Could not acquire MySQL connection from pool (%s), falling back to SQLite", e)'
        new = '''        except Exception as e:
            if not settings.db_allow_sqlite_fallback:
                logger.exception("TiDB/MySQL connection failed and SQLite fallback is disabled.")
                raise RuntimeError("Configured TiDB/MySQL database is unavailable; SQLite fallback is disabled.") from e
            logger.warning("Could not acquire MySQL connection from pool (%s), falling back to local SQLite", e)'''
        src = replace_once(src, old, new, "fail closed when TiDB is unavailable")
    write(rel, src)


def patch_vision_pipeline() -> None:
    rel = "backend/app/vision/vision_pipeline.py"
    src = read(rel)
    if "import urllib.error" not in src:
        src = replace_once(
            src,
            "import urllib.request\n",
            "import urllib.error\nimport urllib.request\n",
            "import urllib.error",
        )
    if "def wait_for_first_frame(" not in src:
        old = '        logger.info("VisionPipeline started for camera %s (url: %s)", self.camera_id, self.camera_url)'
        new = '''        logger.info("VisionPipeline capture and inference threads started for camera #%s.", self.camera_id)

    def wait_for_first_frame(self, timeout_seconds: float = 25.0) -> bool:
        """Wait until the camera source has supplied a decodable frame."""
        deadline = time.monotonic() + max(1.0, float(timeout_seconds))
        while self.is_running and time.monotonic() < deadline:
            with self._frame_lock:
                if self.latest_frame is not None:
                    return True
            time.sleep(0.1)
        with self._frame_lock:
            return self.latest_frame is not None'''
        src = replace_once(src, old, new, "wait for actual camera frame")
    if "CF-Access-Client-Id" not in src:
        old_headers = '''        headers = {
            "ngrok-skip-browser-warning": "true",
            "User-Agent": "MetroSafety-Vision/1.0",
        }
        req = urllib.request.Request(url, headers=headers)'''
        new_headers = '''        headers = {
            "ngrok-skip-browser-warning": "true",
            "User-Agent": "MetroSafety-Vision/1.0",
        }
        # Cloudflare Access service tokens stay on the backend and are never sent to the browser.
        if settings.cf_access_client_id and settings.cf_access_client_secret:
            headers["CF-Access-Client-Id"] = settings.cf_access_client_id
            headers["CF-Access-Client-Secret"] = settings.cf_access_client_secret
        req = urllib.request.Request(url, headers=headers)'''
        src = replace_once(src, old_headers, new_headers, "add Cloudflare Access headers")
    if "except urllib.error.HTTPError as e:" not in src:
        old_stream_err = '''        except Exception as e:
            self.last_error = f"Stream error: {str(e)[:80]}"
            logger.warning("Camera #%s HTTP MJPEG read error on %s: %s", self.camera_id, url, e)'''
        new_stream_err = '''        except urllib.error.HTTPError as e:
            self.last_error = f"Stream error (HTTP {e.code}). Check the source URL and tunnel access policy."
            logger.warning("Camera #%s HTTP MJPEG returned HTTP %s.", self.camera_id, e.code)
        except Exception as e:
            self.last_error = f"Stream error ({type(e).__name__}). Check the source URL and tunnel access policy."
            logger.warning("Camera #%s HTTP MJPEG read failed (%s).", self.camera_id, type(e).__name__)'''
        src = replace_once(src, old_stream_err, new_stream_err, "preserve safe HTTP status code in MJPEG stream error")
    src = src.replace('logger.warning("Camera #%s received HTML instead of video from %s", self.camera_id, url)', 'logger.warning("Camera #%s received HTML instead of video; check the tunnel path and Access policy.", self.camera_id)')
    src = src.replace('logger.warning("Camera #%s HTTP MJPEG stalled >10s on %s, reconnecting...", self.camera_id, url)', 'logger.warning("Camera #%s HTTP MJPEG stalled for more than 10 seconds; reconnecting.", self.camera_id)')
    src = src.replace('logger.warning("Camera #%s HTTP MJPEG read error on %s: %s", self.camera_id, url, e)', 'logger.warning("Camera #%s HTTP MJPEG read failed (%s).", self.camera_id, type(e).__name__)')
    src = src.replace('self.last_error = f"Stream error: {str(e)[:80]}"', 'self.last_error = f"Stream error ({type(e).__name__}). Check the source URL and tunnel access policy."')
    src = src.replace('self.last_error = f"Capture open error: {str(e)[:80]}"', 'self.last_error = f"Capture open error ({type(e).__name__}). Check the camera source."')
    src = src.replace('logger.warning("Error opening camera source %s: %s", source, e)', 'logger.warning("Camera #%s source open failed (%s).", self.camera_id, type(e).__name__)')
    src = src.replace('logger.info("Camera #%s connecting via HTTP MJPEG stream: %s", self.camera_id, source)', 'logger.info("Camera #%s connecting via HTTP MJPEG.", self.camera_id)')
    src = src.replace('logger.info("Camera #%s connecting to video source: %s", self.camera_id, source)', 'logger.info("Camera #%s opening its configured video source.", self.camera_id)')
    src = src.replace('camera_url=str(self.camera_url),', 'camera_url="[encrypted]",')
    src = src.replace('f"TARGET SOURCE: {self.camera_url}"', '"TARGET SOURCE: [PROTECTED CAMERA SOURCE]"')
    write(rel, src)


def patch_camera_repository() -> None:
    rel = "backend/app/repositories/camera_repository.py"
    src = read(rel)
    src = src.replace(
        "SELECT id, camera_id, name, camera_url, zone_id, rtsp_url, is_streaming",
        "SELECT id, camera_id, name, NULL AS camera_url, zone_id, NULL AS rtsp_url, is_streaming",
    )
    if "encrypt_camera_source(" not in src:
        src = replace_once(
            src,
            '        camera_url = camera_data.get("camera_url") or camera_data.get("rtsp_url") or settings.camera_default_url',
            '        # Source credentials are configured through the stream API, which encrypts them.\n'
            '        camera_url = encrypt_camera_source(camera_data.get("camera_url") or camera_data.get("rtsp_url") or settings.camera_default_url or "")',
            "encrypt camera sources in camera create",
        )
    if "from app.core.camera_crypto import encrypt_camera_source" not in src:
        src = replace_once(
            src,
            'from app.core.config import settings',
            'from app.core.config import settings\nfrom app.core.camera_crypto import encrypt_camera_source',
            "camera crypto import",
        )
    src = src.replace('            camera_data.get("rtsp_url"),', '            None,')
    write(rel, src)


def patch_router_auth() -> None:
    routers = {
        "backend/app/controllers/camera_controller.py": ('router = APIRouter(prefix="/cameras", tags=["Cameras"])', 'router = APIRouter(prefix="/cameras", tags=["Cameras"], dependencies=[Depends(get_current_user)])'),
        "backend/app/controllers/zone_controller.py": ('router = APIRouter(prefix="/zones", tags=["Zones"])', 'router = APIRouter(prefix="/zones", tags=["Zones"], dependencies=[Depends(get_current_user)])'),
        "backend/app/controllers/alert_controller.py": ('router = APIRouter(prefix="/alerts", tags=["Alerts"])', 'router = APIRouter(prefix="/alerts", tags=["Alerts"], dependencies=[Depends(get_current_user)])'),
        "backend/app/controllers/metric_controller.py": ('router = APIRouter(prefix="/metrics", tags=["Metrics"])', 'router = APIRouter(prefix="/metrics", tags=["Metrics"], dependencies=[Depends(get_current_user)])'),
    }
    for rel, (old, new) in routers.items():
        src = read(rel)
        if new not in src:
            src = replace_once(src, old, new, f"protect {rel}")
        write(rel, src)

    rel = "backend/app/controllers/telemetry_controller.py"
    src = read(rel)
    if "get_current_user" not in src:
        src = replace_once(src, 'from app.services.stream_service import stream_service', 'from app.services.stream_service import stream_service\nfrom app.core.security_deps import get_current_user', "telemetry auth import")
    if 'dependencies=[Depends(get_current_user)]' not in src:
        src = replace_once(src, 'router = APIRouter(prefix="/telemetry", tags=["Telemetry"])', 'router = APIRouter(prefix="/telemetry", tags=["Telemetry"], dependencies=[Depends(get_current_user)])', "protect telemetry")
    write(rel, src)


def patch_frontend() -> None:
    rel = "frontend/src/pages/Zones.tsx"
    src = read(rel)

    # Strip uncommitted verifyStreamAuth import/hook/modal if present on working tree.
    src = src.replace("  useVerifyStreamAuthMutation,\n", "")
    if "useCreateFeedTicketMutation" not in src:
        src = replace_once(
            src,
            '  useStartStreamMutation,\n  useGetLiveTelemetryQuery,',
            '  useStartStreamMutation,\n  useCreateFeedTicketMutation,\n  useGetLiveTelemetryQuery,',
            "import feed-ticket mutation",
        )

    if "feedTicket" not in src:
        src = replace_once(
            src,
            '  const [feedRequested, setFeedRequested] = useState<boolean>(false);\n  const [cameraUrlInput, setCameraUrlInput] = useState<string>(\n    () => localStorage.getItem("metro_last_camera_url") || ""\n  );',
            '  const [feedRequested, setFeedRequested] = useState<boolean>(false);\n'
            '  const [feedTicket, setFeedTicket] = useState<string | null>(null);\n'
            '  const activeTicketCameraRef = React.useRef<number | null>(null);\n'
            '  const feedTicketRef = React.useRef<string | null>(null);\n'
            '  const [cameraUrlInput, setCameraUrlInput] = useState<string>("");',
            "remove browser persistence of source URLs",
        )

    disk_auth_state = (
        '  const [verifyStreamAuth, { isLoading: isVerifyingAuth }] = useVerifyStreamAuthMutation();\n'
        '  const [pendingStreamAction, setPendingStreamAction] = useState<\n'
        '    { type: "connect"; url: string } | { type: "switch_camera"; cameraId: number } | null\n'
        '  >(null);\n'
        '  const [authPassword, setAuthPassword] = useState<string>("");\n'
        '  const [authError, setAuthError] = useState<string | null>(null);\n'
    )
    src = src.replace(disk_auth_state, "")

    if "createFeedTicket" not in src:
        src = replace_once(
            src,
            '  const [startStream, { isLoading: isStartingStream }] = useStartStreamMutation();',
            '  const [startStream, { isLoading: isStartingStream }] = useStartStreamMutation();\n'
            '  const [createFeedTicket] = useCreateFeedTicketMutation();',
            "add feed ticket mutation hook",
        )

    old_effect = '''  React.useEffect(() => {
    const currentCam = cameras.find((c) => c.id === activeCameraId);
    if (currentCam && (currentCam as any).is_streaming) {
      setFeedRequested(true);
      setStreamError(false);
    }
    const saved = localStorage.getItem("metro_last_camera_url");
    if (saved) return;
    if (currentCam && currentCam.camera_url) {
      const url = currentCam.camera_url;
      const isPrivate = /^https?:\\/\\/(192\\.168\\.|10\\.|172\\.(1[6-9]|2\\d|3[01])\\.|192\\.0\\.0\\.)/i.test(url);
      if (!(isCloudDashboard && isPrivate)) {
        setCameraUrlInput(url);
      }
    }
  }, [activeCameraId, cameras, isCloudDashboard]);'''
    new_effect = '''  React.useEffect(() => {
    let cancelled = false;
    const currentCam = cameras.find((c) => c.id === activeCameraId);
    const isStreaming = Boolean(currentCam && (currentCam as any).is_streaming);

    if (
      activeTicketCameraRef.current === activeCameraId &&
      feedTicketRef.current &&
      isStreaming
    ) {
      return;
    }

    if (activeTicketCameraRef.current !== activeCameraId || !isStreaming) {
      activeTicketCameraRef.current = null;
      feedTicketRef.current = null;
      setFeedTicket(null);
      setFeedRequested(false);
      setStreamError(true);
    }

    if (isStreaming) {
      createFeedTicket({ cameraId: activeCameraId }).unwrap()
        .then((result: any) => {
          if (!cancelled && result?.ticket) {
            activeTicketCameraRef.current = activeCameraId;
            feedTicketRef.current = result.ticket;
            setFeedTicket(result.ticket);
            setFeedRequested(true);
          }
        })
        .catch(() => {
          if (!cancelled) setStreamError(true);
        });
    }
    return () => { cancelled = true; };
  }, [activeCameraId, cameras, createFeedTicket]);'''
    if old_effect in src:
        src = replace_once(src, old_effect, new_effect, "issue feed ticket for already-running camera without teardown")

    new_handlers = '''  const handleConnectStreamUrl = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl !== undefined ? overrideUrl : cameraUrlInput).trim();
    try {
      setStreamFeedback("Connecting...");
      await startStream({ cameraId: activeCameraId, cameraUrl: targetUrl || undefined }).unwrap();
      const ticket = await createFeedTicket({ cameraId: activeCameraId }).unwrap();
      activeTicketCameraRef.current = activeCameraId;
      feedTicketRef.current = ticket.ticket;
      setFeedTicket(ticket.ticket);
      setFeedRequested(true);
      setStreamError(true);
      setSessionTimestamp(Date.now());
      setStreamFeedback("Connected!");
      refetchTelemetry();
      setTimeout(() => setStreamFeedback(null), 3000);
    } catch (err: any) {
      setStreamFeedback(err?.data?.detail || "Failed to connect. Check the source URL and Render logs.");
      setTimeout(() => setStreamFeedback(null), 6000);
    }
  };

  const handleReconnect = async () => {
    try {
      const ticket = await createFeedTicket({ cameraId: activeCameraId }).unwrap();
      activeTicketCameraRef.current = activeCameraId;
      feedTicketRef.current = ticket.ticket;
      setFeedTicket(ticket.ticket);
      setFeedRequested(true);
      setStreamError(true);
      setSessionTimestamp(Date.now());
      refetchTelemetry();
    } catch (err: any) {
      setStreamError(true);
      setStreamFeedback(err?.data?.detail || "Stream is not running. Click Connect first.");
    }
  };'''

    head_handlers = '''  const handleConnectStreamUrl = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl !== undefined ? overrideUrl : cameraUrlInput).trim();
    if (!targetUrl) return;
    try {
      setStreamFeedback("Connecting...");
      localStorage.setItem("metro_last_camera_url", targetUrl);
      await startStream({ cameraId: activeCameraId, cameraUrl: targetUrl }).unwrap();
      setFeedRequested(true);
      setStreamError(false);
      setSessionTimestamp(Date.now());
      setStreamFeedback("Connected!");
      refetchTelemetry();
      setTimeout(() => setStreamFeedback(null), 3000);
    } catch (err: any) {
      setStreamFeedback("Failed to connect");
      setTimeout(() => setStreamFeedback(null), 3500);
    }
  };

  const handleReconnect = () => {
    setFeedRequested(true);
    setStreamError(false);
    setSessionTimestamp(Date.now());
    refetchTelemetry();
  };'''

    disk_handlers = '''  const handleRequestStreamChange = (overrideUrl?: string) => {
    const targetUrl = (overrideUrl !== undefined ? overrideUrl : cameraUrlInput).trim();
    if (!targetUrl) return;
    setAuthPassword("");
    setAuthError(null);
    setPendingStreamAction({ type: "connect", url: targetUrl });
  };

  const handleConfirmStreamAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingStreamAction) return;
    if (!authPassword.trim()) {
      setAuthError("Password is required.");
      return;
    }

    try {
      setAuthError(null);
      if (pendingStreamAction.type === "connect") {
        setStreamFeedback("Connecting...");
        await startStream({
          cameraId: activeCameraId,
          cameraUrl: pendingStreamAction.url,
          password: authPassword,
        }).unwrap();
        setCameraUrlInput(pendingStreamAction.url);
        localStorage.setItem("metro_last_camera_url", pendingStreamAction.url);
        setFeedRequested(true);
        setStreamError(false);
        setSessionTimestamp(Date.now());
        setStreamFeedback("Connected!");
        refetchTelemetry();
        setTimeout(() => setStreamFeedback(null), 3000);
      } else if (pendingStreamAction.type === "switch_camera") {
        await verifyStreamAuth({ password: authPassword }).unwrap();
        setActiveCameraId(pendingStreamAction.cameraId);
        setSessionTimestamp(Date.now());
      }
      setPendingStreamAction(null);
      setAuthPassword("");
    } catch (err: any) {
      const detail = err?.data?.detail || "Authentication failed. Check your password.";
      setAuthError(detail);
      setStreamFeedback(null);
    }
  };

  const handleReconnect = () => {
    setFeedRequested(true);
    setStreamError(false);
    setSessionTimestamp(Date.now());
    refetchTelemetry();
  };'''

    if head_handlers in src:
        src = replace_once(src, head_handlers, new_handlers, "replace HEAD stream handlers")
    elif disk_handlers in src:
        src = replace_once(src, disk_handlers, new_handlers, "replace disk stream auth handlers")
    elif "createFeedTicket({ cameraId: activeCameraId }).unwrap()" not in src:
        raise RuntimeError("Could not find stream connect/reconnect handlers in Zones.tsx.")

    disk_select_onchange = '''              onChange={(e) => {
                const nextId = Number(e.target.value);
                if (nextId === activeCameraId) return;
                setAuthPassword("");
                setAuthError(null);
                setPendingStreamAction({ type: "switch_camera", cameraId: nextId });
              }}'''
    direct_select_onchange = '''              onChange={(e) => {
                setActiveCameraId(Number(e.target.value));
                setSessionTimestamp(Date.now());
              }}'''
    if disk_select_onchange in src:
        src = replace_once(src, disk_select_onchange, direct_select_onchange, "restore direct camera switch")

    src = src.replace(
        'onClick={() => handleRequestStreamChange("0")}',
        'onClick={() => { setCameraUrlInput("0"); handleConnectStreamUrl("0"); }}',
    )
    src = src.replace(
        'onClick={() => handleRequestStreamChange()}',
        'onClick={() => handleConnectStreamUrl()}',
    )

    old_img = '''            {feedRequested && (
              <img
                src={`${API_BASE_URL}/streams/${activeCameraId}/feed?t=${sessionTimestamp}`}'''
    new_img = '''            {feedRequested && feedTicket && (
              <img
                src={`${API_BASE_URL}/streams/${activeCameraId}/feed?ticket=${encodeURIComponent(feedTicket)}&t=${sessionTimestamp}`}'''
    if old_img in src:
        src = replace_once(src, old_img, new_img, "gate MJPEG img on feedTicket and attach signed ticket")

    src = re.sub(
        r"\s*\{/\* Stream Change Password Authentication Modal \*/\}\s*\{pendingStreamAction && \(.*?\n      \)\}\n",
        "\n",
        src,
        count=1,
        flags=re.S,
    )

    src = src.replace(
        "Ensure the backend server is running and your camera source (local webcam or localhost/IP) is accessible.",
        "The backend must be running and the phone source must be reachable from Render. Use a public Cloudflare Tunnel URL for a phone on a private Wi-Fi network.",
    )
    src = src.replace(
        "Private LAN IP detected. Cloud backends (Render) cannot reach private LAN IPs directly: tunnel your phone camera via cloudflared or ngrok and paste the https://.../video URL above.",
        "Private LAN IP detected. Render cannot reach this address directly. Run cloudflared on a device on the phone's Wi-Fi and paste its public HTTPS tunnel URL.",
    )
    write(rel, src)

    rel = "frontend/src/slices/authSlice.ts"
    src = read(rel)
    if "must_change_password?: boolean;" not in src:
        src = replace_once(
            src,
            '  phone_number?: string;\n}',
            '  phone_number?: string;\n  must_change_password?: boolean;\n}',
            "persist first-login forced password state",
        )
    if "!getStoredUser()?.must_change_password" not in src:
        src = replace_once(
            src,
            '  isAuthenticated: Boolean(localStorage.getItem("metro_token")),',
            '  isAuthenticated: Boolean(localStorage.getItem("metro_token")) && !getStoredUser()?.must_change_password,',
            "keep temporary-password sessions on the login screen after refresh",
        )
    if "!action.payload.user.must_change_password" not in src:
        src = replace_once(
            src,
            '      state.isAuthenticated = true;\n      state.error = null;',
            '      state.isAuthenticated = !action.payload.user.must_change_password;\n      state.error = null;',
            "do not unlock platform with temporary password",
        )
    write(rel, src)


def patch_frontend_auth_guard() -> None:
    routes_rel = "frontend/src/routes/AppRoutes.tsx"
    routes_src = read(routes_rel)
    if "ProtectedRoute" not in routes_src:
        routes_src = r'''import React from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Dashboard from "../pages/Dashboard";
import Alerts from "../pages/Alerts";
import Zones from "../pages/Zones";
import Analytics from "../pages/Analytics";
import Settings from "../pages/Settings";
import Login from "../pages/Login";
import { useAppSelector } from "../hooks/storeHooks";

function ProtectedRoute({ children }: { children: React.ReactElement }) {
  const location = useLocation();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const mustChangePassword = useAppSelector(
    (state) => Boolean(state.auth.user?.must_change_password)
  );

  if (!isAuthenticated || mustChangePassword) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/alerts" element={<ProtectedRoute><Alerts /></ProtectedRoute>} />
      <Route path="/zones" element={<ProtectedRoute><Zones /></ProtectedRoute>} />
      <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
'''
    write(routes_rel, routes_src)

    base_api_rel = "frontend/src/api/baseApi.js"
    base_api_src = read(base_api_rel)
    if "baseQueryWithReauth" not in base_api_src:
        base_api_src = r'''import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';
import { API_BASE_URL } from '../utils/constants';
import { logout } from '../slices/authSlice';

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: (headers) => {
    headers.set('Content-Type', 'application/json');
    const token = localStorage.getItem('metro_token');
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  },
});

const baseQueryWithReauth = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);
  const url = typeof args === 'string' ? args : args?.url || '';
  const isPublicAuthEndpoint =
    url.includes('/auth/login') || url.includes('/auth/bootstrap-admin');

  if (result?.error?.status === 401 && !isPublicAuthEndpoint) {
    api.dispatch(logout());
  }
  return result;
};

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: baseQueryWithReauth,
  tagTypes: ['Zone', 'Alert', 'Metric', 'Camera', 'Summary', 'User'],
  endpoints: () => ({}),
});
'''
    write(base_api_rel, base_api_src)


def patch_websocket_auth() -> None:
    ws_ctrl_rel = "backend/app/controllers/websocket_controller.py"
    ws_ctrl_src = read(ws_ctrl_rel)
    if "WS_1008_POLICY_VIOLATION" not in ws_ctrl_src:
        ws_ctrl_src = r'''import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from jose import JWTError, jwt

from app.core.database import get_db_connection
from app.core.security import ALGORITHM, _secret_key
from app.repositories.user_repository import UserRepository
from app.services.connection_manager import manager

logger = logging.getLogger("metro_platform.ws_controller")
router = APIRouter(tags=["WebSocket"])


def _authenticate_websocket(token: str) -> bool:
    if not token:
        return False
    try:
        payload = jwt.decode(token, _secret_key(), algorithms=[ALGORITHM])
        if payload.get("token_type") != "access" or payload.get("password_change_required"):
            return False
        username = payload.get("sub")
        if not username:
            return False
        with get_db_connection() as conn:
            user = UserRepository(conn.cursor()).find_by_username(str(username))
        return bool(user and user.get("is_active", True) and not user.get("must_change_password"))
    except (JWTError, RuntimeError, Exception) as exc:
        logger.warning("WebSocket authentication failed (%s).", type(exc).__name__)
        return False


async def handle_websocket_connection(websocket: WebSocket):
    token = (websocket.query_params.get("token") or "").strip()
    if not _authenticate_websocket(token):
        try:
            await websocket.accept()
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Authentication required")
        except Exception:
            pass
        return

    await manager.connect(websocket)
    try:
        # Send initial confirmation handshake to client
        await websocket.send_json({
            "type": "connection_ack",
            "status": "connected",
            "message": "Connected to Metro Platform live telemetry stream"
        })
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        logger.debug("WebSocket session closed: %s", e)
        manager.disconnect(websocket)


@router.websocket("/ws/live")
async def websocket_live_endpoint(websocket: WebSocket):
    await handle_websocket_connection(websocket)


@router.websocket("/ws")
async def websocket_default_endpoint(websocket: WebSocket):
    await handle_websocket_connection(websocket)


@router.websocket("/api/v1/ws/live")
async def websocket_api_live_endpoint(websocket: WebSocket):
    await handle_websocket_connection(websocket)


@router.websocket("/api/v1/ws")
async def websocket_api_default_endpoint(websocket: WebSocket):
    await handle_websocket_connection(websocket)
'''
    write(ws_ctrl_rel, ws_ctrl_src)

    ws_client_rel = "frontend/src/api/websocket.js"
    ws_client_src = read(ws_client_rel)
    if "intentionalClose" not in ws_client_src:
        ws_client_src = r'''import { WS_BASE_URL } from '../utils/constants';

class WebSocketClient {
  constructor() {
    this.socket = null;
    this.listeners = new Set();
    this.isConnecting = false;
    this.reconnectTimeout = null;
    this.isConnected = false;
    this.intentionalClose = false;
    this.failedAttempts = 0;
    this.connectionStateListeners = new Set();
  }

  connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const token = localStorage.getItem('metro_token');
    if (!token) {
      this.isConnecting = false;
      this.isConnected = false;
      this.notifyConnectionState(false);
      return;
    }

    this.intentionalClose = false;
    this.isConnecting = true;
    let wasOpened = false;
    const separator = WS_BASE_URL.includes('?') ? '&' : '?';
    const wsUrl = `${WS_BASE_URL}${separator}token=${encodeURIComponent(token)}`;

    try {
      this.socket = new WebSocket(wsUrl);

      this.socket.onopen = () => {
        wasOpened = true;
        this.failedAttempts = 0;
        this.isConnected = true;
        this.isConnecting = false;
        this.notifyConnectionState(true);
      };

      this.socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.notifyListeners(data);
        } catch {
          // ignore non-json messages
        }
      };

      this.socket.onclose = (event) => {
        this.isConnected = false;
        this.isConnecting = false;
        this.socket = null;
        this.notifyConnectionState(false);

        if (this.intentionalClose || event?.code === 1008 || !localStorage.getItem('metro_token')) {
          return;
        }
        if (!wasOpened) {
          this.failedAttempts += 1;
          if (this.failedAttempts >= 3) {
            return;
          }
          this.scheduleReconnect(3000 * (2 ** (this.failedAttempts - 1)));
          return;
        }
        this.scheduleReconnect(3000);
      };

      this.socket.onerror = () => {
        if (this.socket && this.socket.readyState !== WebSocket.CLOSED) {
          this.socket.close();
        }
      };
    } catch {
      this.isConnected = false;
      this.isConnecting = false;
      this.notifyConnectionState(false);
      if (!this.intentionalClose && localStorage.getItem('metro_token')) {
        this.scheduleReconnect(3000);
      }
    }
  }

  disconnect() {
    this.intentionalClose = true;
    this.failedAttempts = 0;
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }
    this.isConnected = false;
    this.isConnecting = false;
    if (this.socket) {
      try {
        this.socket.close(1000, 'Client disconnect');
      } catch {
        // ignore close errors
      }
      this.socket = null;
    }
    this.notifyConnectionState(false);
  }

  scheduleReconnect(delayMs = 3000) {
    if (this.reconnectTimeout) clearTimeout(this.reconnectTimeout);
    this.reconnectTimeout = setTimeout(() => {
      this.connect();
    }, delayMs);
  }

  subscribe(listener) {
    this.listeners.add(listener);
    if (!this.isConnected && !this.isConnecting && localStorage.getItem('metro_token')) {
      this.connect();
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  onConnectionChange(listener) {
    this.connectionStateListeners.add(listener);
    listener(this.isConnected);
    return () => {
      this.connectionStateListeners.delete(listener);
    };
  }

  notifyListeners(event) {
    this.listeners.forEach((listener) => {
      try {
        listener(event);
      } catch (err) {
        console.error('Error in websocket event listener:', err);
      }
    });
  }

  notifyConnectionState(state) {
    this.connectionStateListeners.forEach((listener) => {
      try {
        listener(state);
      } catch (err) {
        console.error('Error in connection state listener:', err);
      }
    });
  }

  getStatus() {
    return this.isConnected;
  }
}

export const wsClient = new WebSocketClient();
'''
    write(ws_client_rel, ws_client_src)

    ws_hook_rel = "frontend/src/hooks/useWebSocket.ts"
    ws_hook_src = read(ws_hook_rel)
    if "useAppSelector" not in ws_hook_src:
        ws_hook_src = replace_once(
            ws_hook_src,
            'import { useAppDispatch } from "./storeHooks";',
            'import { useAppDispatch, useAppSelector } from "./storeHooks";',
            "import useAppSelector in useWebSocket",
        )
        ws_hook_src = replace_once(
            ws_hook_src,
            'export function useWebSocket() {\n  const dispatch = useAppDispatch();\n  const { playFallSiren, playCrowdPulse } = useAlarmSound();',
            'export function useWebSocket() {\n'
            '  const dispatch = useAppDispatch();\n'
            '  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);\n'
            '  const token = useAppSelector((state) => state.auth.token);\n'
            '  const { playFallSiren, playCrowdPulse } = useAlarmSound();\n\n'
            '  useEffect(() => {\n'
            '    if (isAuthenticated && token) {\n'
            '      wsClient.connect();\n'
            '    } else {\n'
            '      wsClient.disconnect();\n'
            '    }\n'
            '  }, [isAuthenticated, token]);',
            "sync websocket lifecycle with Redux auth state",
        )
    write(ws_hook_rel, ws_hook_src)


def patch_schemas_and_env() -> None:
    rel = "backend/resources/schema.sql"
    src = read(rel)
    if "must_change_password" not in src:
        src = replace_once(src, '    hashed_password TEXT,', '    hashed_password TEXT,\n    must_change_password INTEGER NOT NULL DEFAULT 0,\n    password_expires_at TIMESTAMP NULL,', "sqlite user password state")
    write(rel, src)

    rel = "backend/resources/schema_mysql.sql"
    src = read(rel)
    if "must_change_password" not in src:
        src = replace_once(src, '    hashed_password VARCHAR(255),', '    hashed_password VARCHAR(255),\n    must_change_password INTEGER NOT NULL DEFAULT 0,\n    password_expires_at TIMESTAMP NULL,', "mysql user password state")
    old_camera_column = '    camera_url VARCHAR(255) NOT NULL,'
    if old_camera_column in src:
        if src.count(old_camera_column) != 2:
            raise RuntimeError("Expected exactly two camera_url VARCHAR columns in the MySQL schema.")
        src = src.replace(old_camera_column, '    camera_url TEXT NOT NULL,', 2)
    write(rel, src)

    rel = "backend/resources/application.properties"
    src = read(rel)
    src = re.sub(r"(?m)^db\.user=.*$", "db.user=", src)
    src = re.sub(r"(?m)^db\.password=.*$", "db.password=", src)
    src = re.sub(r"(?m)^db\.url=.*$", "db.url=", src)
    src = re.sub(r"(?m)^security\.jwt\.secret=.*$", "security.jwt.secret=", src)
    src = re.sub(r"(?m)^db\.tls_enabled=.*$", "db.tls_enabled=false", src)
    if "# Security and local-development defaults" not in src:
        src += "\n# Security and local-development defaults (overridden by Render environment variables)\n"
    for key_line in (
        "db.allow_sqlite_fallback=true",
        "camera.allow_private_sources=true",
        "camera.start_timeout_seconds=25",
        "brevo.sender_name=Metro Platform",
    ):
        key_name = key_line.split("=", 1)[0] + "="
        if key_name not in src:
            if not src.endswith("\n"):
                src += "\n"
            src += key_line + "\n"
    write(rel, src)

    rel = ".env.example"
    src = read(rel)
    src = src.replace("DB_TLS_ENABLED=false", "DB_TLS_ENABLED=true")
    if "DB_ALLOW_SQLITE_FALLBACK" not in src:
        src += r'''

# Production safety: set false on Render so a TiDB outage fails closed.
DB_ALLOW_SQLITE_FALLBACK=false
DB_TLS_ENABLED=true

# Required for camera-source AES-256-GCM encryption. Generate a fresh key:
# python -c "import secrets,base64; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"
CAMERA_CONFIG_ENCRYPTION_KEY=replace-with-url-safe-base64-32-byte-key
ALLOW_PRIVATE_CAMERA_SOURCES=false
STREAM_START_TIMEOUT_SECONDS=25

# Optional Cloudflare Access service token for protected named tunnels.
CF_ACCESS_CLIENT_ID=
CF_ACCESS_CLIENT_SECRET=

# Brevo transactional email. The sender must be verified in Brevo.
BREVO_API_KEY=replace-with-brevo-api-key
BREVO_SENDER_EMAIL=verified-sender@yourdomain.com
BREVO_SENDER_NAME=Metro Platform

# First administrator bootstrap: allow-listed email + secret key configured only in Render.
# Generate key with: python -c "import secrets; print(secrets.token_urlsafe(48))"
INITIAL_ADMIN_EMAIL=admin@yourdomain.com
INITIAL_ADMIN_BOOTSTRAP_KEY=replace-with-a-long-random-bootstrap-key
INITIAL_ADMIN_TEMP_PASSWORD_HOURS=24
'''
    write(rel, src)


def validate_staged_files() -> None:
    for rel, content in sorted(STAGED.items()):
        if not content.strip():
            raise RuntimeError(f"Staged file is empty: {rel}")
        if rel.endswith(".py"):
            compile(content, rel, "exec")
        elif rel.endswith(".sql"):
            if "CREATE TABLE" not in content:
                raise RuntimeError(f"SQL schema check failed for {rel}: missing CREATE TABLE.")

    zones = STAGED.get("frontend/src/pages/Zones.tsx", "")
    for forbidden in (
        "useVerifyStreamAuthMutation",
        "verifyStreamAuth",
        "pendingStreamAction",
        "handleRequestStreamChange",
        "handleConfirmStreamAuth",
        "metro_last_camera_url",
    ):
        if forbidden in zones:
            raise RuntimeError(f"Zones.tsx still contains forbidden reference: {forbidden}")
    for required in ("feedRequested && feedTicket", "createFeedTicket", "handleConnectStreamUrl", "activeTicketCameraRef"):
        if required not in zones:
            raise RuntimeError(f"Zones.tsx missing required symbol: {required}")

    base_api = STAGED.get("frontend/src/api/baseApi.js", "")
    if "store" in re.findall(r"\bimport\b[^\n;]*", base_api):
        raise RuntimeError("baseApi.js must not import store (circular dependency).")
    if "baseQueryWithReauth" not in base_api or "logout" not in base_api:
        raise RuntimeError("baseApi.js missing 401 logout handler.")

    routes = STAGED.get("frontend/src/routes/AppRoutes.tsx", "")
    if "ProtectedRoute" not in routes or 'to="/login"' not in routes:
        raise RuntimeError("AppRoutes.tsx missing ProtectedRoute auth guard.")

    ws_client = STAGED.get("frontend/src/api/websocket.js", "")
    if "disconnect()" not in ws_client or "1008" not in ws_client or "encodeURIComponent(token)" not in ws_client:
        raise RuntimeError("websocket.js missing disconnect(), token param, or 1008 handling.")

    ws_hook = STAGED.get("frontend/src/hooks/useWebSocket.ts", "")
    if "isAuthenticated" not in ws_hook or "wsClient.disconnect()" not in ws_hook:
        raise RuntimeError("useWebSocket.ts missing reactive auth lifecycle.")


# All replacement files are written only after transformations have validated.
def apply(dry_run: bool = False) -> None:
    STAGED.clear()
    patch_config()
    patch_database()
    patch_main()
    patch_vision_pipeline()
    patch_camera_repository()
    patch_router_auth()
    patch_frontend()
    patch_frontend_auth_guard()
    patch_websocket_auth()
    patch_schemas_and_env()

    requirements_path = "backend/requirements.txt"
    requirements = read(requirements_path)
    if not re.search(r"(?m)^cryptography(?:[><=!~\[]|$)", requirements):
        if requirements and not requirements.endswith("\n"):
            requirements += "\n"
        requirements += "cryptography>=42.0.0\n"
    if not re.search(r"(?m)^bcrypt(?:[><=!~\[]|$)", requirements):
        if requirements and not requirements.endswith("\n"):
            requirements += "\n"
        requirements += "bcrypt>=4.0.0\n"
    write(requirements_path, requirements)

    for rel, content in REPLACEMENTS.items():
        write(rel, content)

    validate_staged_files()

    if dry_run:
        py_count = sum(1 for rel in STAGED if rel.endswith(".py"))
        fe_count = sum(1 for rel in STAGED if rel.endswith((".js", ".ts", ".tsx")))
        print(f"DRY RUN OK: validated {len(STAGED)} staged files ({py_count} Python, {fe_count} frontend); no files written.")
        for rel in sorted(STAGED):
            print(f"  [validated] {rel}")
        return

    backup_dir = _create_backup_dir()
    commit_staged_files(backup_dir)
    print("Metro Platform fix applied.")
    print(f"Backup of replaced files: {backup_dir}")
    print("Next: configure the Render/Brevo/TiDB environment variables in README-DEPLOY.md, then deploy.")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Apply or dry-run validate the Metro Platform production fix."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate all anchors, staged transformations, Python syntax, and frontend checks without modifying any files.",
    )
    args = parser.parse_args()
    try:
        apply(dry_run=args.dry_run)
    except Exception as exc:
        print(f"PATCH ABORTED: {exc}", file=sys.stderr)
        print("No replacement files were written after the failed validation step.", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
