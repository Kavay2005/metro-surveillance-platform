import asyncio
import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.core.database import init_db, get_db_connection, clear_all_stream_data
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
            with get_db_connection() as conn:
                cur = conn.cursor()
                # Clean up dummy fake mock zones and cameras
                cur.execute("DELETE FROM cameras WHERE id > 1")
                cur.execute("DELETE FROM zones WHERE id > 1")

                # Ensure Zone #1 corresponds to the configured camera stream
                cur.execute("SELECT id FROM zones WHERE id = 1")
                z = cur.fetchone()
                if not z:
                    cur.execute(
                        "INSERT INTO zones (id, name, code, capacity, warning_threshold, critical_threshold, current_occupancy, density_level, area_sq_meters) VALUES (1, ?, 'CAM-01', ?, ?, ?, 0, 'normal', 50.0)",
                        (configured_name, configured_capacity, warn_thresh, crit_thresh)
                    )
                else:
                    cur.execute(
                        "UPDATE zones SET name = ?, capacity = ?, warning_threshold = ?, critical_threshold = ? WHERE id = 1",
                        (configured_name, configured_capacity, warn_thresh, crit_thresh)
                    )

                # Ensure Camera #1 corresponds to the configured URL and name
                cur.execute("SELECT id FROM cameras WHERE id = 1")
                c = cur.fetchone()
                if not c:
                    cur.execute(
                        "INSERT INTO cameras (id, camera_id, name, camera_url, zone_id, is_streaming, fps, status) VALUES (1, 'CAM-01', ?, ?, 1, 1, 25.0, 'online')",
                        (configured_name, configured_url)
                    )
                else:
                    cur.execute(
                        "UPDATE cameras SET name = ?, camera_url = ?, is_streaming = 1 WHERE id = 1",
                        (configured_name, configured_url)
                    )
        except Exception as e:
            logger.warning("Could not sync camera and zone with application properties: %s", e)



@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting %s v%s...", settings.app_name, settings.app_version)
    seed_initial_data()
    try:
        pipeline = stream_service.start_stream(camera_id=1)
        logger.info("Vision pipeline auto-started on backend for Camera #1 (source: %s)", pipeline.camera_url)
    except Exception as e:
        logger.warning("Could not auto-start stream #1 on boot: %s", e)
    yield
    logger.info("Shutting down %s...", settings.app_name)
    stream_service.stop_all_streams()

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description="Enterprise Industrial Metro Platform Safety Intelligence API (Raw SQL)",
    lifespan=lifespan
)

# CORS Middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.BACKEND_CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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

@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "app_name": settings.app_name,
        "version": settings.app_version,
        "database": f"{settings.db_driver}_raw_sql"
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=settings.server_host,
        port=settings.server_port,
        reload=True
    )
