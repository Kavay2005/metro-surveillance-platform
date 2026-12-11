export const APP_NAME = "Metro Safety";
export const STATION_NAME = "Central Station Operations Console";

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api/v1";
export const WS_BASE_URL = import.meta.env.VITE_WS_URL || 
  ((window.location.protocol === "https:" ? "wss://" : "ws://") + window.location.host + "/ws/live");

export const CHART_MAX_POINTS = 60;
export const AUDIO_ALARM_FALL_FREQ_HIGH = 880;
export const AUDIO_ALARM_FALL_FREQ_LOW = 440;
export const AUDIO_ALARM_CROWD_FREQ = 587;
