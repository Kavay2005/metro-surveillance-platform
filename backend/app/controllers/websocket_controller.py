import logging
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from app.services.connection_manager import manager

logger = logging.getLogger("metro_platform.ws_controller")
router = APIRouter(tags=["WebSocket"])

async def handle_websocket_connection(websocket: WebSocket):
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
