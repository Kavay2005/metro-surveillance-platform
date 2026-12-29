export const APP_NAME = "InfernoGuard AI";
export const STATION_NAME = "Industrial Safety & Vision Operations Console";
export const APP_BUILD_VERSION = "v2.5";

const rawApiUrl = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_API_BASE_URL ||
  ""
)
  .trim()
  .replace(/\/+$/, "");

export const API_BASE_URL = rawApiUrl
  ? rawApiUrl.endsWith("/api/v1")
    ? rawApiUrl
    : `${rawApiUrl}/api/v1`
  : "/api/v1";

const derivedWsUrl = rawApiUrl
  ? `${rawApiUrl.replace(/\/api\/v1$/, "").replace(/^http/i, "ws")}/ws/live`
  : `${window.location.protocol === "https:" ? "wss://" : "ws://"}${window.location.host}/ws/live`;

export const WS_BASE_URL = import.meta.env.VITE_WS_URL || derivedWsUrl;

export const CHART_MAX_POINTS = 60;
export const AUDIO_ALARM_FALL_FREQ_HIGH = 880;
export const AUDIO_ALARM_FALL_FREQ_LOW = 440;
export const AUDIO_ALARM_CROWD_FREQ = 587;
