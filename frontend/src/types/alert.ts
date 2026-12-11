export type AlertType = 
  | "FALL_DETECTED" 
  | "CROWD_WARNING" 
  | "CROWD_CRITICAL" 
  | "CAMERA_OFFLINE" 
  | "EQUIPMENT_ALERT" 
  | "DOOR_FAULT" 
  | "SYSTEM_CHECK";

export type AlertSeverity = "critical" | "warning" | "info" | "resolved";

export type AlertStatus = "new" | "acknowledged" | "false_alarm" | "closed";

export interface Alert {
  id: number;
  alert_type: AlertType;
  severity: AlertSeverity;
  zone_id?: number | null;
  camera_id?: string | null;
  confidence: number;
  message: string;
  clip_url?: string | null;
  status: AlertStatus;
  acknowledged_by?: string | null;
  acknowledged_at?: string | null;
  timestamp: string;
}
