import logging
from typing import Optional, List, Dict, Any
from fastapi import Depends
from app.repositories.user_repository import UserRepository
from app.dto.auth_dto import LoginRequest, RegisterUserRequest, UserDto, AuthResponseDto
from app.core.security import verify_password, get_password_hash, create_access_token
from app.common.exceptions import UnauthorizedException, AlreadyExistException, BadRequestException, NotFoundException, ForbiddenException

logger = logging.getLogger("metro_platform.user_service")

class UserService:
    def __init__(self, user_repo: UserRepository = Depends()):
        self.user_repo = user_repo

    def authenticate_user(self, login_data: LoginRequest) -> AuthResponseDto:
        identifier = (login_data.email or login_data.username or "").strip()
        if not identifier:
            raise BadRequestException("Email or username is required")

        user = self.user_repo.find_by_identifier(identifier)
        if not user or not verify_password(login_data.password, user["hashed_password"]):
            raise UnauthorizedException("Invalid Credentials")

        if not user.get("is_active", True):
            raise ForbiddenException("User account is deactivated")

        token = create_access_token(subject=user["username"])
        user_dto = UserDto.model_validate(user)

        return AuthResponseDto(
            status=200,
            message="Logged in successfully",
            token=token,
            user=user_dto
        )

    def register_user(self, req: RegisterUserRequest) -> AuthResponseDto:
        identifier = req.username or req.email.split("@")[0]
        existing = self.user_repo.find_by_identifier(req.email) or self.user_repo.find_by_username(identifier)
        if existing:
            raise AlreadyExistException("Email or Username already exists")

        new_user = self.user_repo.create({
            "first_name": req.first_name,
            "last_name": req.last_name,
            "username": identifier,
            "email": req.email,
            "hashed_password": get_password_hash(req.password),
            "phone_number": req.phone_number,
            "role": req.role or "OPERATOR",
            "is_active": True
        })

        token = create_access_token(subject=new_user["username"])
        user_dto = UserDto.model_validate(new_user)
        return AuthResponseDto(
            status=201,
            message="Registered Successfully",
            token=token,
            user=user_dto
        )

    def get_user_profile(self, user_id: int) -> Optional[UserDto]:
        user = self.user_repo.find_by_id(user_id)
        if not user:
            raise NotFoundException("User not found")
        return UserDto.model_validate(user)

    def get_all_users(self) -> List[UserDto]:
        users = self.user_repo.find_all()
        return [UserDto.model_validate(u) for u in users]
