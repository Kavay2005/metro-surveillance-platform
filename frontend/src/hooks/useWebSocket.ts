import { useEffect, useRef } from "react";
import { useAppDispatch, useAppSelector } from "./storeHooks";
import { wsClient } from "../api/websocket";
import { useGetAlertsQuery } from "../api/alertApi";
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
  const seenAlertIdsRef = useRef<Set<number> | null>(null);

  const { data: recentAlerts = [] } = useGetAlertsQuery(
    { limit: 10 },
    {
      skip: !isAuthenticated || !token,
      pollingInterval: 5000,
    }
  );

  // Trigger audible beep whenever any new alert/detection is recorded in the system
  useEffect(() => {
    const alerts = Array.isArray(recentAlerts) ? (recentAlerts as Alert[]) : [];
    if (seenAlertIdsRef.current === null) {
      seenAlertIdsRef.current = new Set(alerts.map((a) => a.id));
      return;
    }

    const newAlerts = alerts.filter((a) => !seenAlertIdsRef.current!.has(a.id));
    if (newAlerts.length === 0) return;

    newAlerts.forEach((a) => seenAlertIdsRef.current!.add(a.id));
    const latest = newAlerts[0];
    const isFallOrCritical =
      latest.alert_type === "FALL_DETECTED" ||
      latest.severity?.toLowerCase() === "critical";

    if (isFallOrCritical) {
      dispatch(setActiveCriticalAlert(latest));
      if (latest.alert_type === "FALL_DETECTED") {
        dispatch(openFallModal(latest));
        playFallSiren(4.0);
      } else {
        playCrowdPulse(4);
      }
    } else {
      playCrowdPulse(2);
    }
  }, [recentAlerts, dispatch, playFallSiren, playCrowdPulse]);

  useEffect(() => {
    if (isAuthenticated && token) {
      wsClient.connect();
    } else {
      wsClient.disconnect();
      seenAlertIdsRef.current = null;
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
        playCrowdPulse(4);
      } else if (event.type === "crowd_warning") {
        playCrowdPulse(2);
      } else if (
        event.type === "metric_update" &&
        (event.density_level === "critical" || event.density_level === "warning")
      ) {
        playCrowdPulse(event.density_level === "critical" ? 3 : 1);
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
