export interface Camera {
  id: number;
  camera_id: string;
  name: string;
  zone_id: number;
  fps: number;
  status: "online" | "offline" | "degraded";
  is_streaming?: number | boolean;
  last_frame_time: string;
}
