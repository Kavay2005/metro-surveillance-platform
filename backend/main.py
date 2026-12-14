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
from app.core.database import init_db, get_db_connection, clear_all_stream_data, close_db_pool, get_pool_stats
from app.core.security import get_password_hash
from app.common.exceptions import setup_exception_handlers
from app.repositories.user_repository import UserRepository
from app.repositories.zone_repository import ZoneRepository
from app.repositories.camera_repository import CameraRepository
from app.repositories.alert_repository import AlertRepository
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
    """Initializes tables and seeds default admin, zones, and cameras using parameterized Raw SQL."""
    init_db()
    # Remove stale/test stream data from previous runs as requested
    clear_all_stream_data()
    with get_db_connection() as conn:
        cursor = conn.cursor()
        user_repo = UserRepository(cursor)
        zone_repo = ZoneRepository(cursor)
        camera_repo = CameraRepository(cursor)

        # 1. Seed Default Admin User
        admin_user = user_repo.find_by_username("admin")
        if not admin_user:
            logger.info("Seeding default administrator credentials...")
            user_repo.create({
                "first_name": "Metro",
                "last_name": "Administrator",
                "username": "admin",
                "email": "admin@metrosafety.internal",
                "hashed_password": get_password_hash("admin123"),
                "phone_number": "+1-555-0199",
                "role": "ADMIN",
                "is_active": True
            })

        # 2. Seed / Sync Camera Zone Entry matching configured camera URL and user-defined name
        configured_url = settings.camera_default_url
        configured_name = settings.camera_default_name
        configured_capacity = settings.camera_default_capacity
        warn_thresh = int(configured_capacity * 0.70)
        crit_thresh = int(configured_capacity * 0.90)

        try:
            # Clean up dummy fake mock zones and cameras
            cursor.execute("DELETE FROM cameras WHERE id > 1")
            cursor.execute("DELETE FROM zones WHERE id > 1")

            # Ensure Zone #1 corresponds to the configured camera stream
            cursor.execute("SELECT id FROM zones WHERE id = 1")
            z = cursor.fetchone()
            if not z:
                cursor.execute(
                    "INSERT INTO zones (id, name, code, capacity, warning_threshold, critical_threshold, current_occupancy, density_level, area_sq_meters) VALUES (1, ?, 'CAM-01', ?, ?, ?, 0, 'normal', 50.0)",
                    (configured_name, configured_capacity, warn_thresh, crit_thresh)
                )
            else:
                cursor.execute(
                    "UPDATE zones SET name = ?, capacity = ?, warning_threshold = ?, critical_threshold = ? WHERE id = 1",
                    (configured_name, configured_capacity, warn_thresh, crit_thresh)
                )

            # Ensure Camera #1 exists without forcing an unreachable LAN IP or active stream on boot
            initial_streaming = 1 if (settings.camera_auto_start and configured_url) else 0
            cursor.execute("SELECT id, camera_url FROM cameras WHERE id = 1")
            c = cursor.fetchone()
            if not c:
                cursor.execute(
                    "INSERT INTO cameras (id, camera_id, name, camera_url, zone_id, is_streaming, fps, status) VALUES (1, 'CAM-01', ?, ?, 1, ?, 25.0, 'online')",
                    (configured_name, configured_url or "", initial_streaming)
                )
            else:
                if configured_url:
                    cursor.execute(
                        "UPDATE cameras SET name = ?, camera_url = ?, is_streaming = ? WHERE id = 1",
                        (configured_name, configured_url, initial_streaming)
                    )
                else:
                    cursor.execute(
                        "UPDATE cameras SET name = ?, is_streaming = ? WHERE id = 1",
                        (configured_name, initial_streaming)
                    )
        except Exception as e:
            logger.warning("Could not sync camera and zone with application properties: %s", e)



@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting %s v%s...", settings.app_name, settings.app_version)
    app.state.models = load_models()
    stream_service.set_models(app.state.models)
    logger.info("Models loaded successfully into app.state.models.")
    seed_initial_data()
    if settings.camera_auto_start:
        try:
            pipeline = stream_service.start_stream(camera_id=1)
            logger.info("Vision pipeline auto-started on backend for Camera #1 (source: %s)", pipeline.camera_url)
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

# CORS Middleware (Cloudflare Pages + Localhost)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_origin_regex=settings.cors_allowed_origin_regex or None,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"],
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
