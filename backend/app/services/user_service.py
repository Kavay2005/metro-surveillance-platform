import hmac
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

        # The repository cursor is transaction-scoped. If Resend fails, raising here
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
