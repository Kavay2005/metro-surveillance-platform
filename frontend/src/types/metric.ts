export interface Metric {
  id: number;
  zone_id: number;
  occupancy: number;
  entries: number;
  exits: number;
  density_level: "normal" | "warning" | "critical";
  timestamp: string;
}

export interface FootfallSummary {
  total_occupancy: number;
  total_entries_today: number;
  total_exits_today: number;
  net_flow: number;
  active_alerts_count: number;
  online_cameras_count: number;
  total_cameras_count: number;
  system_uptime: number;
  last_incident_time?: string | null;
}
