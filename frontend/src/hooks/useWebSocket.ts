import { useEffect } from "react";
import { useAppDispatch, useAppSelector } from "./storeHooks";
import { wsClient } from "../api/websocket";
import { setWsConnected } from "../slices/uiSlice";
import { setActiveCriticalAlert, openFallModal } from "../slices/alertSlice";
import { updateCameraHealth } from "../slices/cameraSlice";
import { useAlarmSound } from "./useAlarmSound";
import { WebSocketEvent } from "../types/ws";
import { Alert } from "../types/alert";

export function useWebSocket() {
  const dispatch = useAppDispatch();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const token = useAppSelector((state) => state.auth.token);
  const { playFallSiren, playCrowdPulse } = useAlarmSound();

  useEffect(() => {
    if (isAuthenticated && token) {
      wsClient.connect();
    } else {
      wsClient.disconnect();
    }
  }, [isAuthenticated, token]);

  useEffect(() => {
    // 1. Connection status sync
    const unsubscribeConn = wsClient.onConnectionChange((connected) => {
      dispatch(setWsConnected(connected));
    });

    // 2. Incoming real-time event dispatcher
    const unsubscribeEvents = wsClient.subscribe((event: WebSocketEvent) => {
      if (event.type === "fall_alert") {
        const alertObj: Alert = {
          id: event.alert_id,
          alert_type: "FALL_DETECTED",
          severity: "critical",
          zone_id: event.zone_id,
          camera_id: event.camera_id,
          confidence: event.confidence,
          message: event.message,
          clip_url: event.clip_url,
          status: "new",
          timestamp: event.timestamp,
        };
        dispatch(setActiveCriticalAlert(alertObj));
        dispatch(openFallModal(alertObj));
        playFallSiren(4.0);
      } else if (event.type === "crowd_critical") {
        const crowdAlert: Alert = {
          id: Date.now(),
          alert_type: "CROWD_CRITICAL",
          severity: "critical",
          zone_id: event.zone_id,
          confidence: 1.0,
          message: event.message,
          status: "new",
          timestamp: event.timestamp,
        };
        dispatch(setActiveCriticalAlert(crowdAlert));
      } else if (event.type === "camera_status") {
        dispatch(
          updateCameraHealth({
            cameraId: event.camera_id,
            status: event.status,
            fps: event.fps,
            timestamp: event.last_frame_timestamp,
          })
        );
      }
    });

    return () => {
      unsubscribeConn();
      unsubscribeEvents();
    };
  }, [dispatch, playFallSiren, playCrowdPulse]);
}
