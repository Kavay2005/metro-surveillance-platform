from typing import List, Dict, Any
from fastapi import APIRouter, Depends, status
from app.services.user_service import UserService
from app.dto.auth_dto import LoginRequest, RegisterUserRequest, UserDto, AuthResponseDto
from app.core.security_deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])

@router.post("/login", response_model=AuthResponseDto, status_code=status.HTTP_200_OK)
def login(login_data: LoginRequest, user_service: UserService = Depends()):
    return user_service.authenticate_user(login_data)

@router.post("/register", response_model=AuthResponseDto, status_code=status.HTTP_201_CREATED)
def register(user_in: RegisterUserRequest, user_service: UserService = Depends()):
    return user_service.register_user(user_in)

@router.get("/profile", response_model=AuthResponseDto, status_code=status.HTTP_200_OK)
def get_profile(current_user: Dict[str, Any] = Depends(get_current_user)):
    user_dto = UserDto.model_validate(current_user)
    return AuthResponseDto(
        status=200,
        message="Profile retrieved successfully",
        user=user_dto
    )

@router.get("/me", response_model=UserDto, status_code=status.HTTP_200_OK)
def read_user_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    return UserDto.model_validate(current_user)

@router.get("/users/all", response_model=List[UserDto], status_code=status.HTTP_200_OK)
def get_all_users(
    user_service: UserService = Depends(),
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    return user_service.get_all_users()
