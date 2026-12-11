# AGENTS.md — FastAPI + Raw SQL Enterprise Architecture Guide (Backend)

## 1. Core Architectural Philosophy
This backend repository follows an enterprise layered architecture inspired by Java Spring Boot, adapted for idiomatic Python FastAPI:
- **Strict Layered Separation**: `Controller (Router)` -> `Service` -> `Repository` -> `Database (Raw SQL)`.
- **Raw SQL Only (Zero ORM)**: **DO NOT** use SQLAlchemy, SQLModel, Tortoise-ORM, or Peewee. All database operations must use parameterized Raw SQL queries via native database drivers (`sqlite3`, `psycopg`/`asyncpg`, or `mysql-connector-python`).
- **Configuration via `application.properties`**: All runtime configuration must be read from `resources/application.properties` (with environment variable override support) via `pydantic-settings` in `app/core/config.py`. The application name is configured as `app.name=metroplatform` (with alias `spring.application.name=metroplatform`).
- **No Java-Style Interface Boilerplate**: Do not create `services/impl/` or abstract base classes for standard services and repositories. Use a single concrete class per domain and inject it via FastAPI's `Depends()`.

---

## 2. Standard Directory Layout
Maintain the following directory structure at all times:

```text
backend/
├── AGENTS.md                        # Architecture & agent instructions for backend
├── main.py                          # FastAPI app initialization, lifespan, routers, exception handlers
├── requirements.txt
├── resources/
│   ├── application.properties       # Central configuration file (dot.notation keys, app.name=metroplatform)
│   └── schema.sql                   # Raw SQL DDL schema definitions and indexes
└── app/
    ├── core/
    │   ├── config.py                # Pydantic BaseSettings reading resources/application.properties
    │   ├── database.py              # Raw SQL connection pool, dict row factory, get_db dependency
    │   └── security.py              # JWT creation/verification, password hashing, auth dependencies
    ├── common/
    │   ├── enums.py                 # Domain enumerations (e.g., UserRole, AlertSeverity, ZoneDensity)
    │   └── exceptions.py            # Custom domain exceptions & FastAPI global exception handlers
    ├── controllers/                 # FastAPI APIRouter modules (HTTP & WebSocket endpoints)
    ├── dto/                         # Pydantic BaseModels for Request, Response, and internal transfer
    ├── repositories/                # Parameterized Raw SQL data-access classes
    ├── services/                    # Business logic, validation, and cross-repository orchestration
    └── vision/                      # Computer vision & detector pipelines
```

*(Note: Keep domain-specific compute engines, such as `app/vision/` or `app/workers/`, isolated in their own top-level package under `app/` and invoke them from `app/services/`.)*

---

## 3. Layer-by-Layer Coding Standards

### 3.1 Configuration (`resources/application.properties` & `app/core/config.py`)
- Never hardcode secrets, ports, URLs, or file paths in Python files.
- Define properties in `resources/application.properties` using dot-notation:
  - `app.name=metroplatform`
  - `spring.application.name=metroplatform`
  - `server.port=8000`
  - `db.url=metro_safety.db`
- In `app/core/config.py`, map every property using `Field(..., validation_alias=AliasChoices("app.name", "spring.application.name", "APP_NAME"))` and set `env_file="resources/application.properties"`.

### 3.2 Database & Transactions (`app/core/database.py`)
- Configure the database connection/cursor to return **dictionaries** (`sqlite3.Row` dict factory or cursor description mapping) rather than raw tuples.
- Manage transactions in the `get_db` dependency:
  - Automatically `commit()` when the request context exits cleanly.
  - Automatically `rollback()` if any exception is raised during the request.
  - Always close cursors and release connections in a `finally` block.

### 3.3 Repositories (`app/repositories/*_repository.py`)
- **SQL Exclusivity**: Repositories are the **only** place in the codebase allowed to contain SQL strings.
- **SQL Injection Prevention**: Never use Python `f-strings`, `.format()`, or `%` string interpolation to inject variables into SQL queries. Always use driver-native bind parameters (`?` for SQLite, `%s` for PostgreSQL/MySQL) and pass parameters as a tuple.
- **Return Types**: Return `dict`, `list[dict]`, scalar primitives (`int`, `bool`), or Pydantic DTOs.
- **Naming Conventions**: Use clear data-access method names (`find_by_id`, `find_all`, `find_by_email`, `create`, `update_by_id`, `delete_by_id`, `exists_by_id`).

### 3.4 Services (`app/services/*_service.py`)
- Inject Required Repositories via `__init__(self, repo: DomainRepository = Depends())`.
- Services own all business rules, data transformations, password verification, third-party API calls, and WebSocket notifications.
- Do not raise `fastapi.HTTPException` directly inside services; raise domain exceptions from `app/common/exceptions.py` (e.g., `NotFoundException("Camera not found")`, `AlreadyExistException("Email already registered")`).

### 3.5 Controllers (`app/controllers/*_controller.py`)
- Controllers must remain thin: parse the request via Pydantic DTOs, call the injected Service method, and return a standardized `Response[T]` DTO.
- Group endpoints using `APIRouter(prefix="/api/v1/<resource>", tags=["<Resource>"])`.
- Always declare explicit HTTP status codes (`status.HTTP_200_OK`, `status.HTTP_201_CREATED`).

### 3.6 DTOs & Unified Response (`app/dto/*_dto.py`)
- Separate input and output schemas:
  - `*CreateRequest` / `*UpdateRequest` for incoming payloads.
  - `*Dto` / `*Response` for outgoing data.
- Wrap HTTP JSON responses in a consistent envelope matching our standard:
  ```python
  from typing import Generic, Optional, TypeVar
  from pydantic import BaseModel

  T = TypeVar("T")

  class Response(BaseModel, Generic[T]):
      status_code: int = 200
      message: str = "Success"
      data: Optional[T] = None
  ```

### 3.7 Global Exception Handling (`app/common/exceptions.py`)
- Define explicit exception classes:
  - `NotFoundException` -> Maps to HTTP `404`
  - `AlreadyExistException` -> Maps to HTTP `409`
  - `BadRequestException` -> Maps to HTTP `400`
  - `UnauthorizedException` -> Maps to HTTP `401`
  - `ForbiddenException` -> Maps to HTTP `403`
- Register global exception handlers on the FastAPI `app` instance in `main.py` so every error returns a consistent JSON payload (`status_code`, `message`, `error_details`, `timestamp`).

---

## 4. Agent Execution Checklist
Whenever adding a new feature or refactoring an existing module:
1. Check `resources/schema.sql` and add/update the required SQL table definitions and indexes.
2. Add any new configuration keys to `resources/application.properties` and `app/core/config.py`.
3. Create/update Pydantic request and response models in `app/dto/`.
4. Write parameterized raw SQL queries in `app/repositories/`.
5. Implement business logic and exception checks in `app/services/`.
6. Expose the route in `app/controllers/` and register the router in `main.py`.
