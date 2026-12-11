export interface Zone {
  id: number;
  name: string;
  code: string;
  description?: string;
  capacity: number;
  warning_threshold: number;
  critical_threshold: number;
  current_occupancy: number;
  density_level: "normal" | "warning" | "critical";
  created_at: string;
  updated_at: string;
}

export interface ZoneUpdatePayload {
  capacity?: number;
  warning_threshold?: number;
  critical_threshold?: number;
}
