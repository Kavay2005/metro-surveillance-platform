from typing import Any, Dict, List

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
