export interface Camera {
  id: number;
  camera_id: string;
  name: string;
  zone_id: number;
  fps: number;
  status: "online" | "offline" | "degraded";
  last_frame_time: string;
}
