export interface MetricUpdateEvent {
  type: "metric_update";
  zone_id: number;
  zone_name: string;
  occupancy: number;
  entries: number;
  exits: number;
  density_level: "normal" | "warning" | "critical";
  timestamp: string;
}

export interface FallAlertEvent {
  type: "fall_alert";
  alert_id: number;
  zone_id: number;
  camera_id: string;
  confidence: number;
  message: string;
  clip_url?: string | null;
  timestamp: string;
}

export interface CrowdCriticalEvent {
  type: "crowd_critical";
  zone_id: number;
  occupancy: number;
  capacity: number;
  message: string;
  timestamp: string;
}

export interface CrowdWarningEvent {
  type: "crowd_warning";
  zone_id: number;
  occupancy: number;
  capacity: number;
  message: string;
  timestamp: string;
}

export interface CameraStatusEvent {
  type: "camera_status";
  camera_id: string;
  status: "online" | "offline" | "degraded";
  fps: number;
  last_frame_timestamp: string;
}

export type WebSocketEvent = 
  | MetricUpdateEvent 
  | FallAlertEvent 
  | CrowdCriticalEvent 
  | CrowdWarningEvent 
  | CameraStatusEvent;
