from datetime import datetime, timedelta, timezone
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
