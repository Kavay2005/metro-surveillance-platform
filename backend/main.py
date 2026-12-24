import os

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")

import asyncio
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from model_loader import load_models
from app.core.config import settings
from app.core.database import init_db, get_db_connection, close_db_pool, get_pool_stats
from app.common.exceptions import setup_exception_handlers
from app.controllers import (
    auth_controller,
    zone_controller,
    camera_controller,
    alert_controller,
    metric_controller,
    websocket_controller,
    stream_controller,
    telemetry_controller,
)
from app.services.stream_service import stream_service

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("metro_platform.main")

def seed_initial_data():
    """Initialize schema and non-destructive baseline rows; never reset cloud data."""
    init_db()
    with get_db_connection() as conn:
        cursor = conn.cursor()
        is_mysql = bool(getattr(conn, "_is_mysql", False))

        # Backward-compatible migration for existing TiDB/SQLite databases.
        for statement in (
            "ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0",
            "ALTER TABLE users ADD COLUMN password_expires_at TIMESTAMP NULL",
        ):
            try:
                cursor.execute(statement)
            except Exception as exc:
                message = str(exc).lower()
                if "duplicate column" not in message and "1060" not in message:
                    raise
        if is_mysql:
            # Coalesce legacy NULL values before enforcing NOT NULL + TEXT for AES-GCM ciphertext.
            cursor.execute("UPDATE cameras SET camera_url = '' WHERE camera_url IS NULL")
            cursor.execute("UPDATE crowd_density SET camera_url = '' WHERE camera_url IS NULL")
            cursor.execute("ALTER TABLE cameras MODIFY COLUMN camera_url TEXT NOT NULL")
            cursor.execute("ALTER TABLE crowd_density MODIFY COLUMN camera_url TEXT NOT NULL")

        # Retire the old public default account. It must never remain usable.
        cursor.execute(
            "UPDATE users SET is_active = 0 WHERE username = 'admin' "
            "AND email = 'admin@metrosafety.internal'"
        )
        # Pipelines are in-process and do not survive a Render restart.
        cursor.execute("UPDATE cameras SET is_streaming = 0, status = 'offline'")

        configured_name = settings.camera_default_name
        configured_capacity = settings.camera_default_capacity
        warning = int(configured_capacity * 0.70)
        critical = int(configured_capacity * 0.90)

        cursor.execute("SELECT id FROM zones WHERE id = 1")
        if not cursor.fetchone():
            cursor.execute(
                "INSERT INTO zones (id, name, code, capacity, warning_threshold, "
                "critical_threshold, current_occupancy, density_level, area_sq_meters) "
                "VALUES (1, ?, 'CAM-01', ?, ?, ?, 0, 'normal', 50.0)",
                (configured_name, configured_capacity, warning, critical),
            )

        cursor.execute("SELECT id FROM cameras WHERE id = 1")
        if not cursor.fetchone():
            cursor.execute(
                "INSERT INTO cameras (id, camera_id, name, camera_url, zone_id, is_streaming, fps, status) "
                "VALUES (1, 'CAM-01', ?, '', 1, 0, 25.0, 'offline')",
                (configured_name,),
            )
        else:
            # Preserve configured source URLs and all additional camera records.
            cursor.execute(
                "UPDATE cameras SET is_streaming = 0, status = 'offline' WHERE id = 1"
            )

@asynccontextmanager
async def lifespan(app: FastAPI):
    if not settings.jwt_secret or len(settings.jwt_secret) < 32:
        raise RuntimeError("SECRET_KEY must be configured in Render (minimum 32 characters).")
    logger.info("Starting %s v%s...", settings.app_name, settings.app_version)
    app.state.models = load_models()
    stream_service.set_models(app.state.models)
    logger.info("Models loaded successfully into app.state.models.")
    seed_initial_data()
    if settings.camera_auto_start:
        try:
            pipeline = stream_service.start_stream(camera_id=1)
            logger.info("Vision pipeline auto-started on backend for Camera #1.")
        except Exception as e:
            logger.warning("Could not auto-start stream #1 on boot: %s", e)
    else:
        logger.info("CAMERA_AUTO_START is disabled; waiting for Connect URL from dashboard.")
    yield
    logger.info("Shutting down %s...", settings.app_name)
    stream_service.stop_all_streams()
    close_db_pool()
    app.state.models = None

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Enterprise Industrial Metro Platform Safety Intelligence API (Raw SQL)",
    lifespan=lifespan
)

@app.middleware("http")
async def catch_unhandled_exceptions_inside_cors(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception as exc:
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        message = str(exc) if isinstance(exc, RuntimeError) else f"Internal server error: {type(exc).__name__}"
        return JSONResponse(
            status_code=500,
            content={
                "status_code": 500,
                "message": message,
                "detail": message,
            },
        )


# CORS Middleware (Cloudflare Pages + Localhost)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_origin_regex=settings.cors_allowed_origin_regex or None,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With", "X-Admin-Bootstrap-Key"],
)

# Setup Global Domain Exception Handlers
setup_exception_handlers(app)

# Register Controllers
api_prefix = settings.API_V1_STR
app.include_router(auth_controller.router, prefix=api_prefix)
app.include_router(zone_controller.router, prefix=api_prefix)
app.include_router(camera_controller.router, prefix=api_prefix)
app.include_router(alert_controller.router, prefix=api_prefix)
app.include_router(metric_controller.router, prefix=api_prefix)
app.include_router(stream_controller.router, prefix=api_prefix)
app.include_router(telemetry_controller.router, prefix=api_prefix)
app.include_router(websocket_controller.router)


from fastapi import WebSocket

@app.websocket("/ws/live")
@app.websocket("/ws")
@app.websocket("/api/v1/ws/live")
@app.websocket("/api/v1/ws")
async def root_websocket_endpoint(websocket: WebSocket):
    await websocket_controller.handle_websocket_connection(websocket)

@app.get("/model-status", tags=["Health"])
def model_status(request: Request):
    models = getattr(request.app.state, "models", None) or {}
    return {
        "crowd_detection_loaded": models.get("crowd_detection") is not None,
        "fall_pose_loaded": models.get("fall_pose") is not None,
    }


@app.get("/health", tags=["Health"])
def health_check():
    try:
        with get_db_connection() as conn:
            cur = conn.cursor()
            cur.execute("SELECT 1 AS ok")
            cur.fetchone()
        return {
            "status": "healthy",
            "database": "connected",
            "driver": f"{settings.db_driver}_raw_sql",
            "app_name": settings.app_name,
            "version": settings.app_version,
            "db_pool": get_pool_stats(),
        }
    except Exception as e:
        logger.error("Health check database probe failed: %s", e)
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "unhealthy",
                "database": "disconnected",
                "error": str(e),
            },
        )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.server_host,
        port=settings.server_port,
        reload=True
    )
