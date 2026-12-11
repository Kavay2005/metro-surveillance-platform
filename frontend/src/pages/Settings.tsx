import React from "react";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { toggleSound, setSoundEnabled } from "../slices/alertSlice";
import { setSoundVolume } from "../slices/settingsSlice";
import { useAlarmSound } from "../hooks/useAlarmSound";
import { useGetCamerasQuery } from "../api/cameraApi";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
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
  const { data: cameras = [] } = useGetCamerasQuery(undefined);

  // Stop test audio if the user navigates away
  React.useEffect(() => {
    return () => {
      stopAllAlarms();
    };
  }, [stopAllAlarms]);

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
          System & Station Configuration
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          Alarm acoustics, telemetry streams, camera mapping, and engine parameters
        </p>
      </div>

      {/* 1. Alarm Sound & Web Audio API Settings */}
      <div className="rounded-2xl bg-[#1E293B]/60 border border-white/10 p-5 sm:p-6 backdrop-blur-md shadow-xl space-y-5">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-600/20 text-blue-400 border border-blue-500/30">
              <CustomIcon name="volume_2" size={20} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Station Alarm Audio Engine</h3>
              <p className="text-xs text-slate-400">Procedural Web Audio API sound synthesis</p>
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
          >
            {soundEnabled ? "Alarms Active" : "Alarms Muted"}
          </CustomButton>
        </div>

        {/* Volume Slider */}
        <div className="space-y-2">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-slate-300">Alarm Master Volume:</span>
            <span className="text-blue-400 font-mono">{Math.round(soundVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={soundVolume}
            onChange={(e) => {
              initAudio();
              dispatch(setSoundVolume(parseFloat(e.target.value)));
            }}
            className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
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
      <div className="rounded-2xl bg-[#1E293B]/60 border border-white/10 p-5 sm:p-6 backdrop-blur-md shadow-xl space-y-4">
        <h3 className="text-base font-bold text-white border-b border-white/10 pb-3">
          Core Engine Status
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-white/5 flex flex-col justify-between">
            <span className="text-slate-400">FastAPI Backend</span>
            <div className="flex items-center justify-between mt-2">
              <span className="font-semibold text-white">Port 8000</span>
              <StatusPill status="normal" label="ONLINE" />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-white/5 flex flex-col justify-between">
            <span className="text-slate-400">Database Layer</span>
            <div className="flex items-center justify-between mt-2">
              <span className="font-semibold text-white">MySQL / SQLite</span>
              <StatusPill status="normal" label="CONNECTED" />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-white/5 flex flex-col justify-between">
            <span className="text-slate-400">WebSocket Telemetry</span>
            <div className="flex items-center justify-between mt-2">
              <span className="font-semibold text-white">/ws/live</span>
              <StatusPill status={wsConnected ? "normal" : "critical"} label={wsConnected ? "LIVE" : "DISCONNECTED"} pulse={!wsConnected} />
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-900/60 border border-white/5 flex flex-col justify-between">
            <span className="text-slate-400">AI Logic Engine</span>
            <div className="flex items-center justify-between mt-2">
              <span className="font-semibold text-white">3 Frames / 60s Dedup</span>
              <StatusPill status="normal" label="ACTIVE" />
            </div>
          </div>
        </div>
      </div>

      {/* 3. Camera Streams */}
      <div className="rounded-2xl bg-[#1E293B]/60 border border-white/10 p-5 sm:p-6 backdrop-blur-md shadow-xl space-y-4">
        <h3 className="text-base font-bold text-white border-b border-white/10 pb-3">
          Assigned Station Cameras ({cameras.length})
        </h3>

        <div className="divide-y divide-white/5 text-xs">
          {cameras.map((cam) => (
            <div key={cam.id} className="py-3 flex items-center justify-between">
              <div>
                <span className="font-bold text-white font-mono mr-2">{cam.camera_id}</span>
                <span className="text-slate-300">{cam.name}</span>
                <span className="text-slate-500 font-mono ml-3">Zone {cam.zone_id}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-blue-400">{cam.fps.toFixed(1)} FPS</span>
                <StatusPill status={cam.status} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
