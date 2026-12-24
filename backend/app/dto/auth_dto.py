from datetime import datetime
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
