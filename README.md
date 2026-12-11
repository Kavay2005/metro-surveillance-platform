# Metro Platform Safety Intelligence System

An enterprise real-time computer vision and station telemetry platform designed to monitor metro station platforms for crowd congestion, head counts, and passenger fall incidents. The system combines a FastAPI raw-SQL backend, a multi-model neural vision pipeline with camera rotation invariance, and a React + TypeScript operational dashboard.

---

## Table of Contents

- [Project Description](#project-description)
- [Key Capabilities](#key-capabilities)
- [Architecture & Tech Stack](#architecture--tech-stack)
- [Directory Structure](#directory-structure)
- [Prerequisites](#prerequisites)
- [Getting Started (How to Run)](#getting-started-how-to-run)
  - [1. Start the Backend](#1-start-the-backend)
  - [2. Start the Frontend](#2-start-the-frontend)
- [Configuration](#configuration)
  - [Database (MySQL & SQLite Fallback)](#database-mysql--sqlite-fallback)
  - [Camera Stream Sources](#camera-stream-sources)
- [Default Sign-In Credentials](#default-sign-in-credentials)
- [Dashboard Pages](#dashboard-pages)
- [API & WebSocket Reference](#api--websocket-reference)
- [Telemetry Database Lifecycle](#telemetry-database-lifecycle)

---

## Project Description

Metro stations experience high passenger throughput and dynamic safety risks near platform edges. This platform provides automated, continuous situational awareness by ingesting live video feeds (local webcams, IP camera HTTP/MJPEG streams, or RTSP streams) and running parallel computer vision tasks:

1. **Person Detection & Multi-Object Tracking**: Assigns persistent Track IDs to passengers across frames.
2. **Crowd & Head Counting**: Evaluates both full-body detections and dedicated head detections (`Crowd.pt`) to calculate real-time passenger counts and area density (persons per square meter) across configured station zones.
3. **Pose Estimation & Rotation-Invariant Fall Detection**: Analyzes bounding box geometry and 17-keypoint skeletal pose (`pose.pt`) combined with **Global Motion Compensation (GMC)** (`CameraMotionCompensator`) so camera pan, tilt, roll, or physical shaking does not trigger false fall alerts.
4. **State-Transition Alerting & Live Console**: Emits critical fall alerts strictly on state transitions (`NOT_FALL` to `FALL`), streams annotated MJPEG video with live telemetry overlays, and logs historical metrics for trend analysis.

---

## Key Capabilities

- **Live Annotated Video Stream**: Multipart MJPEG stream (`/api/v1/streams/{camera_id}/feed`) displaying bounding boxes, Track IDs, skeletal keypoints, rotation veto status, and a real-time HUD (`PEOPLE`, `HEADS`, `DENSITY`, `FALLS`, `FPS`).
- **Camera Rotation Invariance (GMC)**:
  - Masks out foreground human bounding boxes and tracks static background features using Shi-Tomasi corners and Lucas-Kanade optical flow (`cv2.estimateAffinePartial2D` with RANSAC).
  - Vetoes fall triggers during active camera rotation plus a stabilization cooldown window.
  - Evaluates human spine vectors and bounding box aspect ratios relative to the estimated scene gravity vector rather than raw image axes.
- **Layered Raw-SQL Backend**: Structured `Controller -> Service -> Repository -> Database` architecture without an ORM, using parameterized SQL queries supporting both MySQL and SQLite.
- **Real-Time Dashboard & Analytics**: Live telemetry polling, WebSocket notifications (`/ws/live`), interactive zone thresholds, alert acknowledgment / false-alarm workflows, and historical Chart.js visualizations.

---

## Architecture & Tech Stack

### Backend (`backend/`)
- **Framework**: FastAPI (`uvicorn` ASGI server)
- **Computer Vision & ML**: Ultralytics (`Crowd.pt`, `pose.pt`, `yolov8n.pt`), OpenCV (`cv2`), NumPy
- **Configuration**: `pydantic-settings` reading `backend/resources/application.properties`
- **Database**: Parameterized Raw SQL via `PyMySQL` (MySQL) with automatic `sqlite3` fallback (`backend/metro_safety.db`)
- **Authentication**: JWT (`python-jose`, HS256) and `passlib[bcrypt]` password hashing

### Frontend (`frontend/`)
- **Framework**: React 19, TypeScript, Vite
- **State Management**: Redux Toolkit + RTK Query (`auth`, `zone`, `metrics`, `alert`, `camera`, `ui`, `settings` slices)
- **Routing**: React Router (`react-router-dom`)
- **UI & Visualization**: Tailwind CSS v4, PrimeReact, Chart.js (`react-chartjs-2`), GSAP, Lenis

---

## Directory Structure

```text
metro_platform/
├── AGENTS.md                        # Workspace engineering & UI standards
├── README.md                        # Project overview and startup guide
├── backend/
│   ├── main.py                      # FastAPI entry point, lifespan, routers, health endpoint
│   ├── run_backend.py               # Convenience Uvicorn runner script (port 8000)
│   ├── requirements.txt             # Python dependencies
│   ├── metro_safety.db              # Local SQLite fallback database
│   ├── ml/
│   │   ├── crowd_detection/         # Crowd head model weights (Crowd.pt) & data.yaml
│   │   ├── fall_pose/               # Fall pose model weights (pose.pt) & data.yaml
│   │   └── trackers/                # Tracker configuration (bytetrack.yaml)
│   ├── resources/
│   │   ├── application.properties   # Central runtime configuration (DB, JWT, ML, camera)
│   │   ├── schema.sql               # SQLite DDL schema
│   │   └── schema_mysql.sql         # MySQL DDL schema
│   └── app/
│       ├── common/                  # Enums & global exception handlers
│       ├── controllers/             # REST & WebSocket API routers
│       ├── core/                    # Config, raw-SQL DB pool, JWT security
│       ├── dto/                     # Pydantic request/response schemas
│       ├── repositories/            # Parameterized Raw SQL data-access layer
│       ├── services/                # Business logic & stream management
│       └── vision/                  # VisionPipeline, FallDetector, CrowdCounter, GMC
└── frontend/
    ├── package.json                 # Node dependencies & npm scripts
    ├── vite.config.ts               # Vite dev server (port 3000) & /api + /ws proxy
    └── src/
        ├── api/                     # RTK Query API slices & WebSocket client
        ├── components/              # Reusable UI components & FallAlertModal
        ├── hooks/                   # Typed Redux hooks
        ├── layout/                  # MainLayout, Navbar, Footer
        ├── pages/                   # Dashboard, Zones, Alerts, Analytics, Settings, Login
        ├── routes/                  # Protected routes configuration
        ├── slices/                  # Redux Toolkit state slices
        ├── types/                   # TypeScript interfaces
        └── utils/                   # Formatting & crowd level utilities
```

---

## Prerequisites

- **Python**: 3.10+ (tested on Python 3.12) with packages from `backend/requirements.txt` plus `ultralytics`, `opencv-python`, and `pymysql` (if using MySQL).
- **Node.js & npm**: Node.js 18+ recommended for the Vite + React frontend.
- **Database** *(optional)*: MySQL 8.0+ running on `127.0.0.1:3306` (if unavailable, the backend automatically falls back to SQLite).

---

## Getting Started (How to Run)

Open two terminals: one for the backend API/vision server and one for the frontend web application.

### 1. Start the Backend

The backend uses relative paths for ML weights, tracker configs, and `resources/application.properties`. Always run it from inside the `backend/` directory:

```powershell
cd backend
```

Install dependencies if needed:

```powershell
pip install -r requirements.txt
```

Start the FastAPI server using one of the following commands:

```powershell
# Option A: Runner script (recommended)
python run_backend.py

# Option B: Uvicorn directly with hot-reload
uvicorn main:app --host 0.0.0.0 --port 8000 --reload

# Option C: Execute main.py directly
python main.py
```

Once running, the backend is available at:
- **API Base**: `http://localhost:8000`
- **Swagger UI (Interactive Docs)**: `http://localhost:8000/docs`
- **ReDoc**: `http://localhost:8000/redoc`
- **Health Check**: `http://localhost:8000/health`
- **WebSocket Stream**: `ws://localhost:8000/ws/live`

### 2. Start the Frontend

In a second terminal, navigate to `frontend/`, install packages, and start the Vite development server:

```powershell
cd frontend
npm install
npm run dev
```

Vite serves the dashboard at **`http://localhost:3000`** and automatically proxies `/api` and `/ws` requests to `http://localhost:8000` (configured in `frontend/vite.config.ts`).

To create a production build and run type checks:

```powershell
cd frontend
npm run build
```

---

## Configuration

Runtime backend settings are centralized in `backend/resources/application.properties`.

### Database (MySQL & SQLite Fallback)
- Default driver is `db.driver=mysql` (`127.0.0.1:3306`, database `metro_safety`).
- On startup, `init_db()` applies the DDL schema (`schema_mysql.sql` or `schema.sql`) and runs backward-compatible `ALTER TABLE` checks.
- If MySQL cannot be reached, `get_db_connection()` automatically falls back to local SQLite (`backend/metro_safety.db`).

### Camera Stream Sources
Set `camera.default.url` in `backend/resources/application.properties` (or pass a URL via the Live Stream console):
- **Local webcam / USB camera**: `camera.default.url=0`
- **Localhost video stream**: `camera.default.url=http://localhost:8080/video`
- **Phone IP Camera (same Wi-Fi/hotspot)**: `camera.default.url=http://192.168.x.x:8080/video`
- **RTSP / IP Camera**: `camera.default.url=rtsp://admin:password@192.168.1.100:554/h264`

---

## Default Sign-In Credentials

On startup, `seed_initial_data()` automatically creates a default administrator account if it does not exist:

- **Username / Email**: `admin` (or `admin@metrosafety.internal`)
- **Password**: `admin123`

You can also register new operator accounts from the **First Time / Sign Up** tab on `/login`.

---

## Dashboard Pages

- **`/` (`Dashboard.tsx`)**: Station overview KPIs (monitored cameras, active alerts, system uptime, last incident), occupancy trend chart, monitored zone cards, and recent alerts feed.
- **`/zones` (`Zones.tsx`)**: Live annotated video stream feed, camera source controls, real-time Crowd Density Telemetry (`Persons`, `Heads`, `Density`), `Active Track IDs` panel, and zone threshold configuration.
- **`/alerts` (`Alerts.tsx`)**: Filterable incident table with severity pills, confidence scores, alert acknowledgment, and false-alarm marking.
- **`/analytics` (`Analytics.tsx`)**: Historical telemetry trends (`Live Person Count`, `Falls Detected`, `Cumulative Alerts`) powered by 5-second snapshots.
- **`/settings` (`Settings.tsx`)**: Alarm acoustics, telemetry stream status, camera mapping, and engine parameters.
- **`/login` (`Login.tsx`)**: Operator Sign In and Sign Up console.

---

## API & WebSocket Reference

All REST endpoints are prefixed with `/api/v1` unless noted:

| Domain | Endpoints | Description |
| :--- | :--- | :--- |
| **Health** | `GET /health` | Service status, app version, active DB driver |
| **Auth** | `POST /api/v1/auth/login`, `POST /api/v1/auth/register`, `GET /api/v1/auth/profile`, `GET /api/v1/auth/me` | JWT login, registration, and operator profile |
| **Zones** | `GET /api/v1/zones`, `POST /api/v1/zones`, `PATCH /api/v1/zones/{zone_id}/occupancy` | Station zone management and occupancy updates |
| **Cameras** | `GET /api/v1/cameras`, `GET /api/v1/cameras/{camera_id}`, `POST /api/v1/cameras` | Camera registry and stream metadata |
| **Streams** | `POST /api/v1/streams/{camera_id}/start`, `POST /api/v1/streams/{camera_id}/stop`, `GET /api/v1/streams/{camera_id}/feed` | Start/stop vision pipeline and serve live MJPEG feed |
| **Telemetry** | `GET /api/v1/telemetry/{camera_id}/live`, `GET /api/v1/telemetry/{camera_id}/history` | Live crowd/head counts, active Track IDs, and historical ledger |
| **Alerts** | `GET /api/v1/alerts`, `POST /api/v1/alerts/{alert_id}/acknowledge`, `POST /api/v1/alerts/{alert_id}/false-alarm` | Alert listing and operator triage actions |
| **Metrics** | `GET /api/v1/metrics/summary`, `GET /api/v1/metrics/history`, `GET /api/v1/metrics/zone/{zone_id}` | Aggregated station metrics and zone history |
| **WebSocket** | `WS /ws/live`, `WS /ws`, `WS /api/v1/ws/live` | Real-time telemetry and incident event stream |

---

## Telemetry Database Lifecycle

- **`crowd_density`**: Live snapshot per camera (`person_count`, `head_count`, `density_value`, `density_level`), upserted every 5 seconds (or on count change).
- **`fall_tracks`**: Ephemeral active track status (`camera_id`, `track_id`, `status`, `confidence`). Automatically cleared (`DELETE FROM fall_tracks WHERE camera_id = ?`) when a camera stream stops.
- **`detection_histories`**: Persistent time-series ledger (`person_count`, `head_count`, `density_value`, `fall_count`, `alerts_sent`) appended every 5 seconds for analytics charts and retained across stream restarts.
- **`alerts`**: Persistent alert log triggered only on `NOT_FALL` to `FALL` state transitions to prevent duplicate per-frame alert spam.
