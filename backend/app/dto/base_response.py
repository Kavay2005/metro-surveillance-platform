from typing import Generic, Optional, TypeVar
from pydantic import BaseModel

T = TypeVar("T")

class Response(BaseModel, Generic[T]):
    status_code: int = 200
    message: str = "Success"
    data: Optional[T] = None
