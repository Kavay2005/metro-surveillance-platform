import React, { useState } from "react";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { toggleSound } from "../slices/alertSlice";
import { setSoundVolume } from "../slices/settingsSlice";
import { useAlarmSound } from "../hooks/useAlarmSound";
import {
  useGetCamerasQuery,
  useCreateCameraMutation,
  useUpdateCameraMutation,
  useDeleteCameraMutation,
} from "../api/cameraApi";
import { useGetZonesQuery } from "../api/zoneApi";
import { useStartStreamMutation, useStopStreamMutation } from "../api/streamApi";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { StatusPill } from "../components/StatusPill";
import { Camera } from "../types/camera";
import { Zone } from "../types/zone";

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
  const { data: zones = [] } = useGetZonesQuery(undefined);
  const [createCamera, { isLoading: isCreating }] = useCreateCameraMutation();
  const [updateCamera, { isLoading: isUpdating }] = useUpdateCameraMutation();
  const [deleteCamera] = useDeleteCameraMutation();
  const [startStream] = useStartStreamMutation();
  const [stopStream] = useStopStreamMutation();

  const [editingCameraId, setEditingCameraId] = useState<number | null>(null);
  const [camName, setCamName] = useState<string>("");
  const [camZoneName, setCamZoneName] = useState<string>("");
  const [camUrl, setCamUrl] = useState<string>("");
  const [camFps, setCamFps] = useState<number>(25);
  const [camFeedback, setCamFeedback] = useState<string | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [busyCameraId, setBusyCameraId] = useState<number | null>(null);

  const resetCameraForm = () => {
    setEditingCameraId(null);
    setCamName("");
    setCamZoneName(zones[0]?.name || "");
    setCamUrl("");
    setCamFps(25);
  };

  const handleEditCamera = (cam: Camera) => {
    const matchedZone = zones.find((z: Zone) => z.id === cam.zone_id);
    setEditingCameraId(cam.id);
    setCamName(cam.name);
    setCamZoneName(cam.zone_name || matchedZone?.name || "");
    setCamUrl("");
    setCamFps(cam.fps || 25);
    setCamError(null);
    setCamFeedback(null);
  };

  const handleSaveCamera = async (e: React.FormEvent) => {
    e.preventDefault();
    setCamError(null);
    setCamFeedback(null);
    if (!camName.trim()) {
      setCamError("Camera name is required.");
      return;
    }
    const trimmedZone = camZoneName.trim();
    const matchedZone = zones.find(
      (z: Zone) => z.name.toLowerCase() === trimmedZone.toLowerCase()
    );
    try {
      if (editingCameraId !== null) {
        const payload: Record<string, unknown> = {
          id: editingCameraId,
          name: camName.trim(),
          fps: Number(camFps) || 25,
        };
        if (trimmedZone) {
          payload.zone_name = trimmedZone;
          if (matchedZone) payload.zone_id = matchedZone.id;
        }
        if (camUrl.trim()) {
          payload.camera_url = camUrl.trim();
        }
        await updateCamera(payload).unwrap();
        setCamFeedback(`Updated camera #${editingCameraId}.`);
      } else {
        if (!camUrl.trim()) {
          setCamError("Stream URL / IP (RTSP, HTTPS tunnel, or webcam index) is required.");
          return;
        }
        await createCamera({
          name: camName.trim(),
          zone_id: matchedZone?.id || 1,
          zone_name: trimmedZone || undefined,
          camera_url: camUrl.trim(),
          fps: Number(camFps) || 25,
        }).unwrap();
        setCamFeedback("Camera added and encrypted.");
      }
      resetCameraForm();
    } catch (err: any) {
      setCamError(err?.data?.detail || "Failed to save camera configuration.");
    }
  };

  const handleToggleStream = async (cam: Camera) => {
    setCamError(null);
    setCamFeedback(null);
    setBusyCameraId(cam.id);
    try {
      if (cam.is_streaming) {
        await stopStream(cam.id).unwrap();
        setCamFeedback(`Stopped ${cam.name}.`);
      } else {
        await startStream({ cameraId: cam.id }).unwrap();
        setCamFeedback(`Connected ${cam.name}.`);
      }
    } catch (err: any) {
      setCamError(err?.data?.detail || `Stream action failed for ${cam.name}.`);
    } finally {
      setBusyCameraId(null);
    }
  };

  const handleDeleteCamera = async (cam: Camera) => {
    setCamError(null);
    setCamFeedback(null);
    setBusyCameraId(cam.id);
    try {
      await deleteCamera(cam.id).unwrap();
      if (editingCameraId === cam.id) {
        resetCameraForm();
      }
      setCamFeedback(`Removed ${cam.name}.`);
    } catch (err: any) {
      setCamError(err?.data?.detail || `Could not delete ${cam.name}.`);
    } finally {
      setBusyCameraId(null);
    }
  };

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
            {isPlayingCrowd ? "Stop Detection Beep" : "Test Detection Beep (587Hz)"}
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
              <StatusPill status={wsConnected ? "normal" : "critical"} label={wsConnected ? "LIVE" : "DISCONNECTED"} />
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

      {/* 3. Camera Streams & Multi-IP Source Management */}
      <div className="rounded-2xl bg-[#1E293B]/60 border border-white/10 p-5 sm:p-6 backdrop-blur-md shadow-xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-base font-bold text-white">
              Assigned Station Cameras & Stream IPs ({cameras.length})
            </h3>
            <p className="text-xs text-slate-400">
              Add or update multiple RTSP / HTTPS tunnel / webcam sources here. Saved URLs are AES-256-GCM encrypted in the database and streamed simultaneously on Live Feed.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveCamera} className="p-4 rounded-xl bg-slate-900/70 border border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-400 font-mono">
              {editingCameraId !== null ? `Edit Camera #${editingCameraId}` : "Add New Camera / Stream IP"}
            </span>
            {editingCameraId !== null && (
              <button
                type="button"
                onClick={resetCameraForm}
                className="text-xs text-slate-400 hover:text-white font-mono"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-300 mb-1">Camera Name</label>
              <input
                type="text"
                value={camName}
                onChange={(e) => setCamName(e.target.value)}
                placeholder="e.g. Platform 2 - Gate B"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-slate-300 mb-1">Assigned Zone</label>
              <input
                type="text"
                list="assigned-zone-suggestions"
                value={camZoneName}
                onChange={(e) => setCamZoneName(e.target.value)}
                placeholder="Type or select zone name"
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white focus:outline-none focus:border-blue-500"
              />
              <datalist id="assigned-zone-suggestions">
                {zones.map((z: Zone) => (
                  <option key={z.id} value={z.name} />
                ))}
              </datalist>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-slate-300 mb-1">
                Stream URL / IP {editingCameraId !== null && "(leave blank to keep existing)"}
              </label>
              <input
                type="text"
                value={camUrl}
                onChange={(e) => setCamUrl(e.target.value)}
                placeholder="https://user:pass@tunnel.ngrok-free.dev/video or rtsp://..."
                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/10 text-white font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs">
              <label className="text-slate-400">FPS:</label>
              <input
                type="number"
                min={1}
                max={60}
                value={camFps}
                onChange={(e) => setCamFps(Number(e.target.value))}
                className="w-20 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/10 text-white font-mono"
              />
            </div>

            <CustomButton
              type="submit"
              variant="primary"
              size="sm"
              loading={isCreating || isUpdating}
            >
              {editingCameraId !== null ? "Save Camera Changes" : "Add Camera"}
            </CustomButton>
          </div>

          {camError && <p className="text-xs font-mono text-red-400">{camError}</p>}
          {camFeedback && <p className="text-xs font-mono text-emerald-400">{camFeedback}</p>}
        </form>

        <div className="divide-y divide-white/5 text-xs">
          {cameras.map((cam: Camera) => (
            <div key={cam.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-white font-mono">{cam.camera_id}</span>
                  <span className="text-slate-200 font-semibold">{cam.name}</span>
                  <span className="text-slate-500 font-mono">{cam.zone_name || `Zone ${cam.zone_id}`}</span>
                </div>
                <p className="text-[11px] font-mono text-slate-400 truncate">
                  {cam.masked_source || (cam.source_configured ? "[Encrypted Source]" : "No stream URL configured")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className="font-mono text-blue-400 mr-1">{cam.fps.toFixed(1)} FPS</span>
                <StatusPill status={cam.status} />
                <CustomButton
                  variant="secondary"
                  size="sm"
                  onClick={() => handleEditCamera(cam)}
                >
                  Edit
                </CustomButton>
                <CustomButton
                  variant={cam.is_streaming ? "danger" : "primary"}
                  size="sm"
                  loading={busyCameraId === cam.id}
                  onClick={() => handleToggleStream(cam)}
                >
                  {cam.is_streaming ? "Stop" : "Connect"}
                </CustomButton>
                {cameras.length > 1 && (
                  <CustomButton
                    variant="outline"
                    size="sm"
                    disabled={busyCameraId === cam.id}
                    onClick={() => handleDeleteCamera(cam)}
                  >
                    Delete
                  </CustomButton>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
