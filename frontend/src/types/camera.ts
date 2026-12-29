export interface Camera {
  id: number;
  camera_id: string;
  name: string;
  zone_id: number;
  zone_name?: string | null;
  fps: number;
  status: "online" | "offline" | "degraded";
  is_streaming?: number | boolean;
  source_configured?: boolean;
  masked_source?: string | null;
  last_frame_time: string;
}
