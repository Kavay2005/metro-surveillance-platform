-- =============================================================================
-- Metro Platform Enterprise MySQL Database Schema
-- Compatible with MySQL 8.0+ / MySQL Workbench
-- =============================================================================

CREATE DATABASE IF NOT EXISTS metro_safety;
USE metro_safety;

-- 1. Users Table
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    first_name VARCHAR(50),
    last_name VARCHAR(50),
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    hashed_password VARCHAR(255),
    must_change_password INTEGER NOT NULL DEFAULT 0,
    password_expires_at TIMESTAMP NULL,
    full_name VARCHAR(100) NOT NULL DEFAULT 'Metro Operator',
    phone_number VARCHAR(25),
    role VARCHAR(20) NOT NULL DEFAULT 'OPERATOR',
    is_active BOOLEAN NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Zones Table
CREATE TABLE IF NOT EXISTS zones (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    code VARCHAR(50) NULL,
    description VARCHAR(255) NULL,
    area_sq_meters FLOAT NOT NULL DEFAULT 50.0,
    max_capacity INT NOT NULL DEFAULT 100,
    capacity INT NOT NULL DEFAULT 100,
    warning_threshold INT NOT NULL DEFAULT 70,
    critical_threshold INT NOT NULL DEFAULT 90,
    current_occupancy INT NOT NULL DEFAULT 0,
    density_level VARCHAR(20) NOT NULL DEFAULT 'normal',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 3. Cameras Table
CREATE TABLE IF NOT EXISTS cameras (
    id INT AUTO_INCREMENT PRIMARY KEY,
    camera_id VARCHAR(50) NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    camera_url TEXT NOT NULL,
    rtsp_url VARCHAR(255) NULL,
    zone_id INT NOT NULL,
    is_streaming INT NOT NULL DEFAULT 0,
    fps FLOAT NOT NULL DEFAULT 25.0,
    status VARCHAR(20) NOT NULL DEFAULT 'online',
    last_frame_time TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE
);

-- 4. Crowd Density Table
CREATE TABLE IF NOT EXISTS crowd_density (
    id INT AUTO_INCREMENT PRIMARY KEY,
    camera_id INT NOT NULL UNIQUE,
    camera_url TEXT NOT NULL,
    zone_id INT NOT NULL,
    person_count INT NOT NULL DEFAULT 0,
    head_count INT NOT NULL DEFAULT 0,
    density_value FLOAT NOT NULL DEFAULT 0.0,
    density_level VARCHAR(20) NOT NULL DEFAULT 'LOW',
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (camera_id) REFERENCES cameras(id) ON DELETE CASCADE,
    FOREIGN KEY (zone_id) REFERENCES zones(id) ON DELETE CASCADE
);

-- 5. Fall Tracks Table
CREATE TABLE IF NOT EXISTS fall_tracks (
    camera_id INT NOT NULL,
    track_id INT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'NOT_FALL',
    confidence FLOAT NOT NULL DEFAULT 0.0,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (camera_id, track_id),
    FOREIGN KEY (camera_id) REFERENCES cameras(id) ON DELETE CASCADE
);

-- 6. Detection Histories Table
CREATE TABLE IF NOT EXISTS detection_histories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    camera_id INT NOT NULL,
    zone_id INT NOT NULL,
    person_count INT NOT NULL DEFAULT 0,
    head_count INT NOT NULL DEFAULT 0,
    density_value FLOAT NOT NULL DEFAULT 0.0,
    fall_count INT NOT NULL DEFAULT 0,
    alerts_sent INT NOT NULL DEFAULT 0,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_det_hist_cam_time (camera_id, timestamp DESC),
    FOREIGN KEY (camera_id) REFERENCES cameras(id) ON DELETE CASCADE
);

-- 7. Alerts Table
CREATE TABLE IF NOT EXISTS alerts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    camera_id INT NULL,
    zone_id INT NULL,
    track_id INT NULL,
    alert_type VARCHAR(50) NOT NULL DEFAULT 'FALL_DETECTED',
    severity VARCHAR(20) NOT NULL DEFAULT 'CRITICAL',
    message VARCHAR(255) NOT NULL,
    confidence FLOAT NOT NULL DEFAULT 1.0,
    clip_url VARCHAR(255) NULL,
    is_acknowledged INT NOT NULL DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'new',
    acknowledged_by VARCHAR(100) NULL,
    acknowledged_at TIMESTAMP NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_alerts_cam_time (camera_id, timestamp DESC)
);

-- 8. Metrics Table
CREATE TABLE IF NOT EXISTS metrics (
    id INT AUTO_INCREMENT PRIMARY KEY,
    zone_id INT NOT NULL,
    occupancy INT NOT NULL,
    entries INT NOT NULL DEFAULT 0,
    exits INT NOT NULL DEFAULT 0,
    density_level VARCHAR(20) NOT NULL DEFAULT 'normal',
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
