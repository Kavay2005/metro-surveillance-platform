-- =============================================================================
-- Metro Platform Unified Real-Time Vision & Raw SQL Telemetry Schema
-- Supports SQLite and MySQL
-- =============================================================================

PRAGMA foreign_keys = ON;

-- 1. Users Table (Authentication)
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name TEXT,
    last_name TEXT,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    hashed_password TEXT,
    must_change_password INTEGER NOT NULL DEFAULT 0,
    password_expires_at TIMESTAMP NULL,
    full_name TEXT NOT NULL DEFAULT 'Metro Operator',
    role TEXT NOT NULL DEFAULT 'OPERATOR',
    phone_number TEXT,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Zones Table
CREATE TABLE IF NOT EXISTS zones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    code TEXT,
    description TEXT,
    area_sq_meters REAL NOT NULL DEFAULT 50.0,
    max_capacity INTEGER NOT NULL DEFAULT 100,
    capacity INTEGER NOT NULL DEFAULT 100,
    warning_threshold INTEGER NOT NULL DEFAULT 70,
    critical_threshold INTEGER NOT NULL DEFAULT 90,
    current_occupancy INTEGER NOT NULL DEFAULT 0,
    density_level TEXT NOT NULL DEFAULT 'normal',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Cameras Table (Stores Phone IP Camera URL: RTSP or HTTP MJPEG)
CREATE TABLE IF NOT EXISTS cameras (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    camera_id TEXT UNIQUE,
    name TEXT NOT NULL,
    camera_url TEXT NOT NULL, -- e.g. http://192.168.1.45:8080/video or 0
    rtsp_url TEXT,
    zone_id INTEGER NOT NULL,
    is_streaming INTEGER NOT NULL DEFAULT 0,
    fps REAL NOT NULL DEFAULT 25.0,
    status TEXT NOT NULL DEFAULT 'online',
    last_frame_time TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE
);

-- 4. Crowd Density Table (Real-time state per camera, updated continuously)
CREATE TABLE IF NOT EXISTS crowd_density (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    camera_id INTEGER NOT NULL UNIQUE,
    camera_url TEXT NOT NULL,
    zone_id INTEGER NOT NULL,
    person_count INTEGER NOT NULL DEFAULT 0,
    head_count INTEGER NOT NULL DEFAULT 0,
    density_value REAL NOT NULL DEFAULT 0.0,      -- people per sq meter
    density_level TEXT NOT NULL DEFAULT 'LOW',    -- LOW, MODERATE, HIGH, CRITICAL
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (camera_id) REFERENCES cameras(id) ON DELETE CASCADE,
    FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE
);

-- 5. Fall Tracks Table (Active ByteTrack IDs & Pose Status - RESETS WHEN STREAM ENDS)
CREATE TABLE IF NOT EXISTS fall_tracks (
    camera_id INTEGER NOT NULL,
    track_id INTEGER NOT NULL,                    -- ByteTrack ID (1, 2, 3...)
    status TEXT NOT NULL DEFAULT 'NOT_FALL',      -- 'NOT_FALL' or 'FALL'
    confidence REAL NOT NULL DEFAULT 0.0,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (camera_id, track_id),
    FOREIGN KEY (camera_id) REFERENCES cameras(id) ON DELETE CASCADE
);

-- 6. Detection Histories Table (Permanent Time-Series Log for Chart.js - NEVER RESETS ON STREAM STOP)
CREATE TABLE IF NOT EXISTS detection_histories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    camera_id INTEGER NOT NULL,
    zone_id INTEGER NOT NULL,
    person_count INTEGER NOT NULL DEFAULT 0,
    head_count INTEGER NOT NULL DEFAULT 0,
    density_value REAL NOT NULL DEFAULT 0.0,
    fall_count INTEGER NOT NULL DEFAULT 0,        -- Number of people in FALL state at this interval
    alerts_sent INTEGER NOT NULL DEFAULT 0,       -- Cumulative or interval alerts triggered
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (camera_id) REFERENCES cameras(id) ON DELETE CASCADE
);

-- 7. Alerts Table (Persistent Alert Log triggered when track_id changes NOT_FALL -> FALL)
CREATE TABLE IF NOT EXISTS alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    camera_id INTEGER,
    zone_id INTEGER,
    track_id INTEGER,
    alert_type TEXT NOT NULL DEFAULT 'FALL_DETECTED',
    severity TEXT NOT NULL DEFAULT 'CRITICAL',
    message TEXT NOT NULL,
    confidence REAL NOT NULL DEFAULT 1.0,
    clip_url TEXT,
    is_acknowledged INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'new',
    acknowledged_by TEXT,
    acknowledged_at TIMESTAMP,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 8. Metrics Legacy Table (kept for historical compatibility)
CREATE TABLE IF NOT EXISTS metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    zone_id INTEGER NOT NULL,
    occupancy INTEGER NOT NULL,
    entries INTEGER NOT NULL DEFAULT 0,
    exits INTEGER NOT NULL DEFAULT 0,
    density_level TEXT NOT NULL DEFAULT 'normal',
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_det_hist_cam_time ON detection_histories(camera_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_cam_time ON alerts(camera_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_cameras_cam_id ON cameras(camera_id);
CREATE INDEX IF NOT EXISTS idx_fall_tracks_cam ON fall_tracks(camera_id);
