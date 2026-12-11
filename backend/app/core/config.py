import os
from functools import lru_cache
from typing import List, Union
from pydantic import Field, AliasChoices
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    # Application Info
    app_name: str = Field(
        default="metroplatform",
        validation_alias=AliasChoices("app.name", "PROJECT_NAME", "APP_NAME")
    )
    app_version: str = Field(
        default="1.0.0",
        validation_alias=AliasChoices("app.version", "APP_VERSION")
    )
    api_v1_str: str = "/api/v1"

    # Server Configuration
    server_host: str = Field(
        default="0.0.0.0",
        validation_alias=AliasChoices("server.host", "SERVER_HOST")
    )
    server_port: int = Field(
        default=8000,
        validation_alias=AliasChoices("server.port", "SERVER_PORT")
    )

    # Database Configuration (Raw SQL)
    db_driver: str = Field(
        default="mysql",
        validation_alias=AliasChoices("db.driver", "DB_DRIVER")
    )
    db_url: str = Field(
        default="mysql://root:Rcc#121@127.0.0.1:3306/metro_safety",
        validation_alias=AliasChoices("db.url", "DB_URL", "DATABASE_URL")
    )
    db_host: str = Field(
        default="127.0.0.1",
        validation_alias=AliasChoices("db.host", "DB_HOST")
    )
    db_port: int = Field(
        default=3306,
        validation_alias=AliasChoices("db.port", "DB_PORT")
    )
    db_user: str = Field(
        default="root",
        validation_alias=AliasChoices("db.user", "DB_USER")
    )
    db_password: str = Field(
        default="Rcc#121",
        validation_alias=AliasChoices("db.password", "DB_PASSWORD")
    )
    db_name: str = Field(
        default="metro_safety",
        validation_alias=AliasChoices("db.name", "DB_NAME")
    )
    db_pool_min: int = Field(
        default=2,
        validation_alias=AliasChoices("db.pool.min_size", "DB_POOL_MIN")
    )
    db_pool_max: int = Field(
        default=10,
        validation_alias=AliasChoices("db.pool.max_size", "DB_POOL_MAX")
    )

    # Security & JWT Configuration
    jwt_secret: str = Field(
        default="metro-platform-super-secure-production-jwt-secret-key-2026-xyz",
        validation_alias=AliasChoices("security.jwt.secret", "jwt.secret", "SECRET_KEY")
    )
    jwt_algorithm: str = Field(
        default="HS256",
        validation_alias=AliasChoices("security.jwt.algorithm", "JWT_ALGORITHM")
    )
    jwt_expiration_minutes: int = Field(
        default=1440,
        validation_alias=AliasChoices("security.jwt.expiration_minutes", "ACCESS_TOKEN_EXPIRE_MINUTES")
    )

    # CORS
    cors_allowed_origins: Union[str, List[str]] = Field(
        default="http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000,http://127.0.0.1:5173",
        validation_alias=AliasChoices("cors.allowed_origins", "CORS_ORIGINS")
    )

    # AI Vision & Logic Engine Rules
    fall_confirmation_frames: int = 3
    alert_debounce_seconds: int = 60
    occupancy_smoothing_alpha: float = 0.3
    warning_threshold_ratio: float = 0.70
    critical_threshold_ratio: float = 0.90
    simulator_update_interval_seconds: float = 2.0

    # ML Models & ByteTrack Paths
    ml_crowd_model_path: str = Field(
        default="ml/crowd_detection/weights/Crowd.pt",
        validation_alias=AliasChoices("ml.crowd.model_path", "ML_CROWD_MODEL_PATH")
    )
    ml_crowd_data_yaml: str = Field(
        default="ml/crowd_detection/data.yaml",
        validation_alias=AliasChoices("ml.crowd.data_yaml", "ML_CROWD_DATA_YAML")
    )
    ml_fall_model_path: str = Field(
        default="ml/fall_pose/weights/pose.pt",
        validation_alias=AliasChoices("ml.fall.model_path", "ML_FALL_MODEL_PATH")
    )
    ml_fall_data_yaml: str = Field(
        default="ml/fall_pose/data.yaml",
        validation_alias=AliasChoices("ml.fall.data_yaml", "ML_FALL_DATA_YAML")
    )
    ml_tracker_config_path: str = Field(
        default="ml/trackers/bytetrack.yaml",
        validation_alias=AliasChoices("ml.tracker.config_path", "ML_TRACKER_CONFIG_PATH")
    )
    ml_confidence_threshold: float = Field(
        default=0.30,
        validation_alias=AliasChoices("ml.confidence_threshold", "ML_CONFIDENCE_THRESHOLD")
    )
    ml_fall_aspect_ratio_threshold: float = Field(
        default=1.25,
        validation_alias=AliasChoices("ml.fall.aspect_ratio_threshold", "ML_FALL_ASPECT_RATIO_THRESHOLD")
    )
    ml_db_sync_interval_seconds: int = Field(
        default=5,
        validation_alias=AliasChoices("ml.db_sync_interval_seconds", "ML_DB_SYNC_INTERVAL_SECONDS")
    )
    camera_default_name: str = Field(
        default="Platform 1 - Phone IP Cam",
        validation_alias=AliasChoices("camera.default.name", "CAMERA_DEFAULT_NAME")
    )
    camera_default_url: str = Field(
        default="http://192.168.1.7:8080/video",
        validation_alias=AliasChoices("camera.default.url", "CAMERA_DEFAULT_URL")
    )
    camera_default_capacity: int = Field(
        default=50,
        validation_alias=AliasChoices("camera.default.capacity", "CAMERA_DEFAULT_CAPACITY")
    )


    # Backwards-compatibility properties for existing code references
    @property
    def PROJECT_NAME(self) -> str:
        return self.app_name

    @property
    def API_V1_STR(self) -> str:
        return self.api_v1_str

    @property
    def SECRET_KEY(self) -> str:
        return self.jwt_secret

    @property
    def ACCESS_TOKEN_EXPIRE_MINUTES(self) -> int:
        return self.jwt_expiration_minutes

    @property
    def BACKEND_CORS_ORIGINS(self) -> List[str]:
        if isinstance(self.cors_allowed_origins, list):
            return self.cors_allowed_origins
        return [o.strip() for o in self.cors_allowed_origins.split(",") if o.strip()]

    @property
    def FALL_CONFIRMATION_FRAMES(self) -> int:
        return self.fall_confirmation_frames

    @property
    def ALERT_DEBOUNCE_SECONDS(self) -> int:
        return self.alert_debounce_seconds

    @property
    def OCCUPANCY_SMOOTHING_ALPHA(self) -> float:
        return self.occupancy_smoothing_alpha

    @property
    def WARNING_THRESHOLD_RATIO(self) -> float:
        return self.warning_threshold_ratio

    @property
    def CRITICAL_THRESHOLD_RATIO(self) -> float:
        return self.critical_threshold_ratio

    @property
    def SIMULATOR_UPDATE_INTERVAL_SECONDS(self) -> float:
        return self.simulator_update_interval_seconds

    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(__file__), "..", "..", "resources", "application.properties"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

@lru_cache
def get_settings() -> Settings:
    return Settings()

settings = get_settings()
