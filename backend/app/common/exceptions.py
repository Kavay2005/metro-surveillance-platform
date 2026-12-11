from datetime import datetime, timezone
from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

class BaseDomainException(Exception):
    def __init__(self, message: str, status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR, details: any = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.details = details

class NotFoundException(BaseDomainException):
    def __init__(self, message: str = "Resource not found", details: any = None):
        super().__init__(message=message, status_code=status.HTTP_404_NOT_FOUND, details=details)

class AlreadyExistException(BaseDomainException):
    def __init__(self, message: str = "Resource already exists", details: any = None):
        super().__init__(message=message, status_code=status.HTTP_409_CONFLICT, details=details)

class BadRequestException(BaseDomainException):
    def __init__(self, message: str = "Bad Request", details: any = None):
        super().__init__(message=message, status_code=status.HTTP_400_BAD_REQUEST, details=details)

class UnauthorizedException(BaseDomainException):
    def __init__(self, message: str = "Unauthorized", details: any = None):
        super().__init__(message=message, status_code=status.HTTP_401_UNAUTHORIZED, details=details)

class ForbiddenException(BaseDomainException):
    def __init__(self, message: str = "Forbidden", details: any = None):
        super().__init__(message=message, status_code=status.HTTP_403_FORBIDDEN, details=details)

def setup_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(BaseDomainException)
    async def domain_exception_handler(request: Request, exc: BaseDomainException):
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "status_code": exc.status_code,
                "message": exc.message,
                "error_details": exc.details,
                "timestamp": datetime.now(timezone.utc).isoformat()
            }
        )
