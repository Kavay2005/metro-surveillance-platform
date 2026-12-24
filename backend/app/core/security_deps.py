from typing import Any, Dict, Optional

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
