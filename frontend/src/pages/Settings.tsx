import React from "react";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { toggleSound } from "../slices/alertSlice";
import { setSoundVolume } from "../slices/settingsSlice";
import { useAlarmSound } from "../hooks/useAlarmSound";
import { useGetCamerasQuery } from "../api/cameraApi";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { Skeleton } from "../components/Skeleton";
import { StatusPill } from "../components/StatusPill";

export default function Settings() {
  const dispatch = useAppDispatch();
  const soundEnabled = useAppSelector((state) => state.alert.soundEnabled);
  const soundVolume = useAppSelector((state) => state.settings.soundVolume);
  const wsConnected = useAppSelector((state) => state.ui.wsConnected);

  const {
    toggleFallSiren,
    toggleCrowdPulse,
    stopAllAlarms,
    isPlayingFall,
    isPlayingCrowd,
    initAudio,
  } = useAlarmSound();
  const {
    data: cameras = [],
    isLoading: isCamerasLoading,
    isError: isCamerasError,
    refetch: refetchCameras,
  } = useGetCamerasQuery(undefined);

  // Stop test audio if the user navigates away
  React.useEffect(() => {
    return () => {
      stopAllAlarms();
    };
  }, [stopAllAlarms]);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#262A2E] pb-4">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-[11px] font-mono tabular-nums text-[#D94E1F] uppercase tracking-wider">
            [05] SYSTEM CONFIGURATION
          </span>
        </div>
        <h1 className="text-xl sm:text-2xl font-semibold text-[#EDEDEC] tracking-tight">
          System & Facility Configuration
        </h1>
        <p className="text-xs sm:text-sm text-[#9BA1A6] mt-1">
          Alarm acoustics, telemetry streams, camera mapping, and engine parameters
        </p>
      </div>

      {/* 1. Alarm Sound & Web Audio API Settings */}
      <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#262A2E] pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-sm bg-[#0D0F11] text-[#D94E1F] border border-[#262A2E] shrink-0">
              <CustomIcon name="volume_2" size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC]">
                Safety Alarm Audio Engine
              </h3>
              <p className="text-xs text-[#9BA1A6]">
                Procedural Web Audio API sound synthesis
              </p>
            </div>
          </div>

          <CustomButton
            variant={soundEnabled ? "primary" : "secondary"}
            size="sm"
            onClick={() => {
              if (soundEnabled) {
                stopAllAlarms();
              }
              dispatch(toggleSound());
            }}
            className="self-start sm:self-center shrink-0"
          >
            {soundEnabled ? "Alarms Active" : "Alarms Muted"}
          </CustomButton>
        </div>

        {/* Volume Slider */}
        <div className="space-y-2">
          <div className="flex justify-between text-xs font-medium">
            <span className="text-[#EDEDEC]">Alarm Master Volume:</span>
            <span className="text-[#D94E1F] font-mono tabular-nums">
              {Math.round(soundVolume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={soundVolume}
            aria-label="Alarm Master Volume"
            onChange={(e) => {
              initAudio();
              dispatch(setSoundVolume(parseFloat(e.target.value)));
            }}
            className="w-full h-1.5 bg-[#0D0F11] border border-[#262A2E] rounded-none appearance-none cursor-pointer accent-[#D94E1F]"
          />
        </div>

        {/* Audio Test Triggers */}
        <div className="pt-2 flex flex-wrap gap-3">
          <CustomButton
            variant={isPlayingFall ? "secondary" : "danger"}
            size="sm"
            icon={isPlayingFall ? "square" : "flame"}
            onClick={() => {
              initAudio();
              if (soundVolume <= 0) {
                dispatch(setSoundVolume(0.5));
              }
              toggleFallSiren(8.0, true);
            }}
          >
            {isPlayingFall ? "Stop Fall Alert Sound" : "Test Fall Alert Sound (alert.mp3)"}
          </CustomButton>

          <CustomButton
            variant={isPlayingCrowd ? "secondary" : "warning"}
            size="sm"
            icon={isPlayingCrowd ? "square" : "alert_triangle"}
            onClick={() => {
              initAudio();
              if (soundVolume <= 0) {
                dispatch(setSoundVolume(0.5));
              }
              toggleCrowdPulse(12, true);
            }}
          >
            {isPlayingCrowd ? "Stop Crowd Warning Pulse" : "Test Crowd Warning Pulse (587Hz)"}
          </CustomButton>
        </div>
      </div>

      {/* 2. System Health Telemetry */}
      <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 space-y-4">
        <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC] border-b border-[#262A2E] pb-3">
          Core Engine Status
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-sm bg-[#0D0F11] border border-[#262A2E] flex flex-col justify-between min-w-0">
            <span className="text-[#9BA1A6]">FastAPI Backend</span>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
              <span className="font-mono tabular-nums font-medium text-[#EDEDEC]">Port 8000</span>
              <StatusPill status="normal" label="ONLINE" />
            </div>
          </div>

          <div className="p-3.5 rounded-sm bg-[#0D0F11] border border-[#262A2E] flex flex-col justify-between min-w-0">
            <span className="text-[#9BA1A6]">Database Layer</span>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
              <span className="font-mono font-medium text-[#EDEDEC]">MySQL / SQLite</span>
              <StatusPill status="normal" label="CONNECTED" />
            </div>
          </div>

          <div className="p-3.5 rounded-sm bg-[#0D0F11] border border-[#262A2E] flex flex-col justify-between min-w-0">
            <span className="text-[#9BA1A6]">WebSocket Telemetry</span>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
              <span className="font-mono font-medium text-[#EDEDEC]">/ws/live</span>
              <StatusPill
                status={wsConnected ? "normal" : "critical"}
                label={wsConnected ? "LIVE" : "DISCONNECTED"}
                pulse={!wsConnected}
              />
            </div>
          </div>

          <div className="p-3.5 rounded-sm bg-[#0D0F11] border border-[#262A2E] flex flex-col justify-between min-w-0">
            <span className="text-[#9BA1A6]">AI Logic Engine</span>
            <div className="flex flex-wrap items-center justify-between gap-2 mt-2">
              <span className="font-mono tabular-nums font-medium text-[#EDEDEC]">
                3 Frames / 60s Dedup
              </span>
              <StatusPill status="normal" label="ACTIVE" />
            </div>
          </div>
        </div>
      </div>

      {/* 3. Assigned Optical Cameras */}
      <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 space-y-4">
        <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC] border-b border-[#262A2E] pb-3 font-mono tabular-nums">
          Assigned Optical Cameras ({cameras.length})
        </h3>

        {isCamerasError ? (
          <div
            role="alert"
            className="rounded-sm bg-[#0D0F11] border border-[#B91C1C] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <CustomIcon name="alert_triangle" size={16} className="text-[#FCA5A5] shrink-0 mt-0.5" />
              <span className="text-xs font-mono text-[#EDEDEC]">
                Unable to load assigned camera inventory.
              </span>
            </div>
            <CustomButton variant="outline" size="sm" icon="refresh" onClick={() => refetchCameras()}>
              Retry
            </CustomButton>
          </div>
        ) : isCamerasLoading ? (
          <div className="space-y-2.5" role="status" aria-label="Loading assigned optical cameras">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : cameras.length === 0 ? (
          <div className="py-6 text-center text-xs font-mono text-[#6E7681]">
            No optical cameras registered in facility inventory.
          </div>
        ) : (
          <div className="divide-y divide-[#262A2E] text-xs">
            {cameras.map((cam) => (
              <div
                key={cam.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
                  <span className="font-semibold text-[#EDEDEC] font-mono tabular-nums">
                    {cam.camera_id}
                  </span>
                  <span className="text-[#EDEDEC] truncate">{cam.name}</span>
                  <span className="text-[#9BA1A6] font-mono tabular-nums">
                    Zone {cam.zone_id}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono tabular-nums text-[#93C5FD]">
                    {cam.fps.toFixed(1)} FPS
                  </span>
                  <StatusPill status={cam.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
