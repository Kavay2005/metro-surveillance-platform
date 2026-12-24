import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from jose import JWTError, jwt

from app.core.database import get_db_connection
from app.core.security import ALGORITHM, _secret_key
from app.repositories.user_repository import UserRepository
from app.services.connection_manager import manager

logger = logging.getLogger("metro_platform.ws_controller")
router = APIRouter(tags=["WebSocket"])


def _authenticate_websocket(token: str) -> bool:
    if not token:
        return False
    try:
        payload = jwt.decode(token, _secret_key(), algorithms=[ALGORITHM])
        if payload.get("token_type") != "access" or payload.get("password_change_required"):
            return False
        username = payload.get("sub")
        if not username:
            return False
        with get_db_connection() as conn:
            user = UserRepository(conn.cursor()).find_by_username(str(username))
        return bool(user and user.get("is_active", True) and not user.get("must_change_password"))
    except (JWTError, RuntimeError, Exception) as exc:
        logger.warning("WebSocket authentication failed (%s).", type(exc).__name__)
        return False


async def handle_websocket_connection(websocket: WebSocket):
    token = (websocket.query_params.get("token") or "").strip()
    if not _authenticate_websocket(token):
        try:
            await websocket.accept()
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Authentication required")
        except Exception:
            pass
        return

    await manager.connect(websocket)
    try:
        # Send initial confirmation handshake to client
        await websocket.send_json({
            "type": "connection_ack",
            "status": "connected",
            "message": "Connected to Metro Platform live telemetry stream"
        })
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        logger.debug("WebSocket session closed: %s", e)
        manager.disconnect(websocket)


@router.websocket("/ws/live")
async def websocket_live_endpoint(websocket: WebSocket):
    await handle_websocket_connection(websocket)


@router.websocket("/ws")
async def websocket_default_endpoint(websocket: WebSocket):
    await handle_websocket_connection(websocket)


@router.websocket("/api/v1/ws/live")
async def websocket_api_live_endpoint(websocket: WebSocket):
    await handle_websocket_connection(websocket)


@router.websocket("/api/v1/ws")
async def websocket_api_default_endpoint(websocket: WebSocket):
    await handle_websocket_connection(websocket)
