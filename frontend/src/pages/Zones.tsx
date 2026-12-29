import React, { useState } from "react";
import { Link } from "react-router-dom";

import { useGetZonesQuery, useUpdateZoneThresholdsMutation } from "../api/zoneApi";
import { useGetCamerasQuery } from "../api/cameraApi";
import {
  useStartStreamMutation,
  useStopStreamMutation,
  useStartAllStreamsMutation,
  useStopAllStreamsMutation,
  useCreateFeedTicketMutation,
  useGetLiveTelemetryQuery,
} from "../api/streamApi";

import { StatusPill } from "../components/StatusPill";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { Camera } from "../types/camera";
import { Zone } from "../types/zone";
import { API_BASE_URL } from "../utils/constants";
import { useAlarmSound } from "../hooks/useAlarmSound";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { selectZone, closeZoneDrawer } from "../slices/zoneSlice";

interface CameraFeedTileProps {
  camera: Camera;
  isSelected: boolean;
  onSelect: (cameraId: number) => void;
}

function CameraFeedTile({ camera, isSelected, onSelect }: CameraFeedTileProps) {
  const [ticket, setTicket] = useState<string | null>(null);
  const [streamError, setStreamError] = useState<boolean>(true);
  const [tileTs, setTileTs] = useState<number>(Date.now());
  const [tileFeedback, setTileFeedback] = useState<string | null>(null);
  const ticketRef = React.useRef<string | null>(null);

  const [startStream, { isLoading: isStarting }] = useStartStreamMutation();
  const [stopStream, { isLoading: isStopping }] = useStopStreamMutation();
  const [createFeedTicket] = useCreateFeedTicketMutation();

  const isStreaming = Boolean(camera.is_streaming);

  React.useEffect(() => {
    let cancelled = false;
    if (!isStreaming) {
      ticketRef.current = null;
      setTicket(null);
      setStreamError(true);
      return;
    }
    if (ticketRef.current) {
      return;
    }
    createFeedTicket({ cameraId: camera.id })
      .unwrap()
      .then((res: any) => {
        if (!cancelled && res?.ticket) {
          ticketRef.current = res.ticket;
          setTicket(res.ticket);
          setTileTs(Date.now());
        }
      })
      .catch(() => {
        if (!cancelled) setStreamError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [camera.id, isStreaming, createFeedTicket]);

  const handleConnectSaved = async () => {
    setTileFeedback(null);
    try {
      await startStream({ cameraId: camera.id }).unwrap();
      const res = await createFeedTicket({ cameraId: camera.id }).unwrap();
      ticketRef.current = res.ticket;
      setTicket(res.ticket);
      setStreamError(true);
      setTileTs(Date.now());
      onSelect(camera.id);
    } catch (err: any) {
      setTileFeedback(err?.data?.detail || "Unable to connect saved source.");
    }
  };

  const handleStop = async () => {
    setTileFeedback(null);
    try {
      await stopStream(camera.id).unwrap();
      ticketRef.current = null;
      setTicket(null);
      setStreamError(true);
    } catch (err: any) {
      setTileFeedback(err?.data?.detail || "Failed to stop camera.");
    }
  };

  const handleRetryTicket = async () => {
    setTileFeedback(null);
    try {
      const res = await createFeedTicket({ cameraId: camera.id }).unwrap();
      ticketRef.current = res.ticket;
      setTicket(res.ticket);
      setStreamError(true);
      setTileTs(Date.now());
    } catch (err: any) {
      setTileFeedback(err?.data?.detail || "Camera is not streaming.");
    }
  };

  return (
    <div
      className={`rounded-xl bg-[#0D0F11] border p-3 space-y-2.5 transition-colors ${
        isSelected ? "border-blue-500/60" : "border-[#262A2E]"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onSelect(camera.id)}
          className="text-left min-w-0"
        >
          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                !streamError && isStreaming ? "bg-emerald-400" : "bg-amber-500"
              }`}
            />
            <span className="text-xs font-bold text-white truncate">
              {camera.name}
            </span>
            <span className="text-[10px] font-mono text-slate-400">
              #{camera.id}
            </span>
          </div>
          <p className="text-[10px] font-mono text-slate-500 truncate mt-0.5">
            {camera.masked_source || "No URL in Settings"}
          </p>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {isStreaming ? (
            <>
              <CustomButton variant="secondary" size="sm" onClick={handleRetryTicket}>
                Retry
              </CustomButton>
              <CustomButton
                variant="danger"
                size="sm"
                loading={isStopping}
                onClick={handleStop}
              >
                Stop
              </CustomButton>
            </>
          ) : (
            <CustomButton
              variant="primary"
              size="sm"
              loading={isStarting}
              onClick={handleConnectSaved}
            >
              Connect
            </CustomButton>
          )}
        </div>
      </div>

      <div className="w-full aspect-video rounded-lg bg-black border border-white/10 relative overflow-hidden flex items-center justify-center">
        {isStreaming && ticket && (
          <img
            src={`${API_BASE_URL}/streams/${camera.id}/feed?ticket=${encodeURIComponent(ticket)}&t=${tileTs}`}
            alt={`Live feed ${camera.name}`}
            className={`w-full h-full object-contain ${
              streamError ? "opacity-0 absolute inset-0" : "opacity-100"
            }`}
            onLoad={() => setStreamError(false)}
            onError={() => setStreamError(true)}
          />
        )}
        {(!isStreaming || streamError) && (
          <div className="relative z-10 text-center p-3 text-slate-400">
            <CustomIcon name="video" size={28} className="mx-auto mb-1.5 text-slate-500" />
            <p className="text-[11px] font-mono">
              {isStreaming ? "Loading live frames..." : "Camera Offline"}
            </p>
          </div>
        )}
      </div>

      {tileFeedback && (
        <p className="text-[11px] font-mono text-red-400">{tileFeedback}</p>
      )}
    </div>
  );
}

export default function Zones() {
  const dispatch = useAppDispatch();
  const { data: zones = [], isLoading: isZonesLoading } = useGetZonesQuery(undefined);
  const { data: cameras = [] } = useGetCamerasQuery(undefined);
  const selectedZoneId = useAppSelector((state) => state.zone.selectedZoneId);
  const selectedZone = zones.find((z) => z.id === selectedZoneId) || null;

  // Active stream state (supports dynamic ngrok / cloudflared tunnel URLs)
  const [activeCameraId, setActiveCameraId] = useState<number>(1);
  const [sessionTimestamp, setSessionTimestamp] = useState<number>(Date.now());
  const [streamError, setStreamError] = useState<boolean>(true);
  const [feedRequested, setFeedRequested] = useState<boolean>(false);
  const [feedTicket, setFeedTicket] = useState<string | null>(null);
  const activeTicketCameraRef = React.useRef<number | null>(null);
  const feedTicketRef = React.useRef<string | null>(null);
  const [cameraUrlInput, setCameraUrlInput] = useState<string>("");
  const [streamFeedback, setStreamFeedback] = useState<string | null>(null);
  const [startStream, { isLoading: isStartingStream }] = useStartStreamMutation();
  const [startAllStreams, { isLoading: isStartingAll }] = useStartAllStreamsMutation();
  const [stopAllStreams, { isLoading: isStoppingAll }] = useStopAllStreamsMutation();
  const [createFeedTicket] = useCreateFeedTicketMutation();
  const [viewMode, setViewMode] = useState<"grid" | "single">("grid");
  const [batchFeedback, setBatchFeedback] = useState<string | null>(null);

  // 5-Second Real-Time Polling Queries
  const { data: telemetry, refetch: refetchTelemetry } = useGetLiveTelemetryQuery(activeCameraId, {
    pollingInterval: 5000,
  });


  // Zone threshold editor state
  const [editWarning, setEditWarning] = useState<number>(0);
  const [editCritical, setEditCritical] = useState<number>(0);
  const [editCapacity, setEditCapacity] = useState<number>(0);

  React.useEffect(() => {
    if (selectedZone) {
      setEditWarning(selectedZone.warning_threshold);
      setEditCritical(selectedZone.critical_threshold);
      setEditCapacity(selectedZone.capacity);
    }
  }, [selectedZone]);

  const [updateThresholds, { isLoading: isSaving }] = useUpdateZoneThresholdsMutation();

  const handleSelectZone = (zone: Zone) => {
    dispatch(selectZone(zone.id));
    setEditWarning(zone.warning_threshold);
    setEditCritical(zone.critical_threshold);
    setEditCapacity(zone.capacity);
  };

  const handleSaveThresholds = async () => {
    if (!selectedZone) return;
    try {
      await updateThresholds({
        zoneId: selectedZone.id,
        data: {
          warning_threshold: Number(editWarning),
          critical_threshold: Number(editCritical),
          capacity: Number(editCapacity),
        },
      }).unwrap();
      dispatch(closeZoneDrawer());
    } catch (err) {
      console.error("Failed to update thresholds:", err);
    }
  };

  const isCloudDashboard =
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1";

  const isPrivateLanUrl = /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.0\.0\.|127\.0\.0\.1|localhost)/i.test(
    cameraUrlInput.trim()
  );

  React.useEffect(() => {
    let cancelled = false;
    const currentCam = cameras.find((c) => c.id === activeCameraId);
    const isStreaming = Boolean(currentCam && (currentCam as any).is_streaming);

    if (
      activeTicketCameraRef.current === activeCameraId &&
      feedTicketRef.current &&
      isStreaming
    ) {
      return;
    }

    if (activeTicketCameraRef.current !== activeCameraId || !isStreaming) {
      activeTicketCameraRef.current = null;
      feedTicketRef.current = null;
      setFeedTicket(null);
      setFeedRequested(false);
      setStreamError(true);
    }

    if (isStreaming) {
      createFeedTicket({ cameraId: activeCameraId }).unwrap()
        .then((result: any) => {
          if (!cancelled && result?.ticket) {
            activeTicketCameraRef.current = activeCameraId;
            feedTicketRef.current = result.ticket;
            setFeedTicket(result.ticket);
            setFeedRequested(true);
          }
        })
        .catch(() => {
          if (!cancelled) setStreamError(true);
        });
    }
    return () => { cancelled = true; };
  }, [activeCameraId, cameras, createFeedTicket]);

  const handleConnectStreamUrl = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl !== undefined ? overrideUrl : cameraUrlInput).trim();
    try {
      setStreamFeedback("Connecting...");
      await startStream({ cameraId: activeCameraId, cameraUrl: targetUrl || undefined }).unwrap();
      const ticket = await createFeedTicket({ cameraId: activeCameraId }).unwrap();
      activeTicketCameraRef.current = activeCameraId;
      feedTicketRef.current = ticket.ticket;
      setFeedTicket(ticket.ticket);
      setFeedRequested(true);
      setStreamError(true);
      setSessionTimestamp(Date.now());
      setStreamFeedback("Connected!");
      refetchTelemetry();
      setTimeout(() => setStreamFeedback(null), 3000);
    } catch (err: any) {
      setStreamFeedback(err?.data?.detail || "Failed to connect. Check the source URL and Render logs.");
      setTimeout(() => setStreamFeedback(null), 6000);
    }
  };

  const handleReconnect = async () => {
    try {
      const ticket = await createFeedTicket({ cameraId: activeCameraId }).unwrap();
      activeTicketCameraRef.current = activeCameraId;
      feedTicketRef.current = ticket.ticket;
      setFeedTicket(ticket.ticket);
      setFeedRequested(true);
      setStreamError(true);
      setSessionTimestamp(Date.now());
      refetchTelemetry();
    } catch (err: any) {
      setStreamError(true);
      setStreamFeedback(err?.data?.detail || "Stream is not running. Click Connect first.");
    }
  };


  const handleStartAll = async () => {
    setBatchFeedback(null);
    try {
      const res: any = await startAllStreams(undefined).unwrap();
      const startedCount = res?.started?.length || 0;
      const failedCount = res?.failed?.length || 0;
      setBatchFeedback(
        failedCount > 0
          ? `Started ${startedCount}, ${failedCount} failed (check Settings URLs).`
          : `Started ${startedCount} configured camera(s).`
      );
      refetchTelemetry();
    } catch (err: any) {
      setBatchFeedback(err?.data?.detail || "Batch start failed.");
    }
  };

  const handleStopAll = async () => {
    setBatchFeedback(null);
    try {
      await stopAllStreams(undefined).unwrap();
      setBatchFeedback("Stopped all active streams.");
      refetchTelemetry();
    } catch (err: any) {
      setBatchFeedback(err?.data?.detail || "Failed to stop streams.");
    }
  };

  const activeTracks = telemetry?.tracks || [];
  const fallCountInTracks = activeTracks.filter((t: any) => t.status === "FALL").length;
  const personCount = telemetry?.crowd?.person_count ?? 0;
  const densityLevel = (telemetry?.crowd?.density_level || "LOW").toUpperCase();
  const { playFallSiren, playCrowdPulse } = useAlarmSound();
  const prevFallCountRef = React.useRef<number>(0);
  const prevPersonCountRef = React.useRef<number>(0);

  React.useEffect(() => {
    if (fallCountInTracks > prevFallCountRef.current) {
      playFallSiren(4.0);
    } else if (
      personCount > 0 &&
      (prevPersonCountRef.current === 0 ||
        densityLevel === "HIGH" ||
        densityLevel === "CRITICAL")
    ) {
      playCrowdPulse(densityLevel === "CRITICAL" ? 3 : 1);
    }
    prevFallCountRef.current = fallCountInTracks;
    prevPersonCountRef.current = personCount;
  }, [fallCountInTracks, personCount, densityLevel, playFallSiren, playCrowdPulse]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
            24/7 STREAM
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Manage camera IPs/RTSP URLs in{" "}
            <Link to="/settings" className="text-blue-400 hover:underline font-mono">
              Settings
            </Link>{" "}
            and monitor single or multi-camera feeds below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg bg-slate-900 border border-white/10 p-0.5 text-xs font-mono">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`px-2.5 py-1 rounded-md ${
                viewMode === "grid" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              All Feeds ({cameras.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("single")}
              className={`px-2.5 py-1 rounded-md ${
                viewMode === "single" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
              }`}
            >
              Single Focus
            </button>
          </div>

          <CustomButton
            variant="primary"
            size="sm"
            loading={isStartingAll}
            onClick={handleStartAll}
          >
            Connect All
          </CustomButton>
          <CustomButton
            variant="outline"
            size="sm"
            loading={isStoppingAll}
            onClick={handleStopAll}
          >
            Stop All
          </CustomButton>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-mono">Inspect:</span>
            <select
              value={activeCameraId}
              onChange={(e) => {
                setActiveCameraId(Number(e.target.value));
                setSessionTimestamp(Date.now());
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-900 border border-white/10 text-white text-xs font-mono focus:border-blue-500"
            >
              {cameras.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (ID: #{c.id})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {batchFeedback && (
        <div className="px-3 py-2 rounded-lg bg-slate-900 border border-white/10 text-xs font-mono text-slate-200">
          {batchFeedback}
        </div>
      )}

      {/* Critical Fall Alert Banner if Active Fall Detected */}
      {fallCountInTracks > 0 && (
        <div className="rounded-2xl bg-red-950/80 border border-red-500/50 p-4 flex items-center justify-between gap-4 shadow-[0_0_25px_rgba(239,68,68,0.4)]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-red-600/30 text-red-400 border border-red-500">
              <CustomIcon name="alert_triangle" size={24} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white uppercase tracking-wider font-display">
                Emergency Fall Event Active ({fallCountInTracks} Confirmed)
              </h4>
              <p className="text-xs text-red-200">
                Track ID confirmed in FALL state. Database event recorded & dispatch alerted.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded bg-red-600 text-white font-mono text-xs font-bold">
            CRITICAL
          </span>
        </div>
      )}

      {/* 2. Live Video Feed & Active Telemetry Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 Cols: Multi-Camera Grid or Single Camera MJPEG Stream */}
        <div className="lg:col-span-8 rounded-2xl bg-[#14171A] border border-[#262A2E] p-4 sm:p-5 flex flex-col justify-between shadow-xl">
          {viewMode === "grid" ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-sm sm:text-base font-bold text-white font-display">
                  Multi-Camera Vision Wall ({cameras.length} Registered)
                </h3>
                <Link to="/settings" className="text-xs font-mono text-blue-400 hover:underline">
                  Manage Camera IPs →
                </Link>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {cameras.map((cam: Camera) => (
                  <CameraFeedTile
                    key={cam.id}
                    camera={cam}
                    isSelected={cam.id === activeCameraId}
                    onSelect={(id) => setActiveCameraId(id)}
                  />
                ))}
              </div>
            </div>
          ) : (
            <>
          <div className="flex items-center justify-between mb-3 border-b border-white/10 pb-3">
            <div className="flex items-center gap-2.5">
              <span className={`w-2.5 h-2.5 rounded-full ${!streamError ? "bg-emerald-400" : "bg-amber-500"}`} />
              <h3 className="text-sm sm:text-base font-bold text-white font-display">
                Vision Overlay Feed (MJPEG Stream)
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono text-slate-400">
                Camera #{activeCameraId} • {!streamError ? "LIVE INFERENCE" : "STANDBY / RECONNECTING"}
              </span>
              {streamError && (
                <CustomButton
                  variant="secondary"
                  size="sm"
                  onClick={handleReconnect}
                  icon="refresh"
                >
                  Retry
                </CustomButton>
              )}
            </div>
          </div>

          {/* Stream Source / Tunnel URL & Camera Controller Bar */}
          <div className="mb-3 p-2.5 rounded-lg bg-[#0D0F11] border border-[#262A2E] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-1 min-w-[260px]">
                <span className="text-[11px] font-mono text-slate-400 whitespace-nowrap">
                  TUNNEL / SOURCE URL:
                </span>
                <input
                  type="text"
                  value={cameraUrlInput}
                  onChange={(e) => setCameraUrlInput(e.target.value)}
                  placeholder="https://your-tunnel.trycloudflare.com/video or 0"
                  className="flex-1 px-2.5 py-1 text-xs font-mono bg-[#14171A] border border-[#262A2E] text-slate-200 rounded focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setCameraUrlInput("0"); handleConnectStreamUrl("0"); }}
                  className="px-2 py-1 text-[11px] font-mono rounded bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 transition-colors"
                  title="Connect Local Webcam (0)"
                >
                  Webcam (0)
                </button>
                <CustomButton
                  variant="primary"
                  size="sm"
                  onClick={() => handleConnectStreamUrl()}
                  disabled={isStartingStream}
                >
                  {isStartingStream ? "Connecting..." : "Connect"}
                </CustomButton>
                {streamFeedback && (
                  <span className="text-[11px] font-mono text-emerald-400">
                    {streamFeedback}
                  </span>
                )}
              </div>
            </div>
            {isCloudDashboard && isPrivateLanUrl && (
              <p className="text-[11px] font-mono text-amber-400">
                Private LAN IP detected. Render cannot reach this address directly. Run cloudflared on a device on the phone's Wi-Fi and paste its public HTTPS tunnel URL.
              </p>
            )}
          </div>

          {/* Video Player Box */}
          <div className="w-full aspect-video rounded-xl bg-black border border-white/10 relative overflow-hidden flex items-center justify-center">
            {feedRequested && feedTicket && (
              <img
                src={`${API_BASE_URL}/streams/${activeCameraId}/feed?ticket=${encodeURIComponent(feedTicket)}&t=${sessionTimestamp}`}
                alt="Live AI Annotated Camera Stream"
                className={`w-full h-full object-contain ${streamError ? "opacity-0 absolute inset-0" : "opacity-100"}`}
                onLoad={() => setStreamError(false)}
                onError={() => {
                  setStreamError(true);
                }}
              />
            )}

            {streamError && (
              <div className="relative z-10 text-center p-6 text-slate-400 max-w-md">
                <CustomIcon name="video" size={44} className="mx-auto mb-3 text-slate-500" />
                <p className="text-sm font-semibold text-slate-200">
                  Awaiting Backend Vision Stream (Camera #{activeCameraId})
                </p>
                <p className="text-xs text-slate-400 mt-1 mb-4">
                  The feed is managed by the FastAPI backend pipeline. The backend must be running and the phone source must be reachable from Render. Use a public Cloudflare Tunnel URL for a phone on a private Wi-Fi network.
                </p>
                <CustomButton
                  variant="primary"
                  size="sm"
                  onClick={handleReconnect}
                  icon="refresh"
                >
                  Reconnect Feed
                </CustomButton>
              </div>
            )}

            {/* In-feed HUD Overlay */}
            {!streamError && (
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded bg-black/70 border border-white/10 text-[11px] font-mono text-emerald-400">
                NEURAL VISION PIPELINE ACTIVE
              </div>
            )}
          </div>
            </>
          )}
        </div>

        {/* Right 4 Cols: Live Snapshot & Fall Tracks Table */}
        <div className="lg:col-span-4 space-y-5">
          {/* Real-time Density Gauge */}
          <div className="rounded-2xl bg-[#14171A] border border-[#262A2E] p-5 shadow-xl space-y-4">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider font-display border-b border-white/10 pb-2">
              Crowd Density Telemetry
            </h3>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-xl bg-slate-900 border border-white/5">
                <span className="text-[10px] uppercase font-mono text-slate-400">Persons</span>
                <p className="text-xl font-bold font-mono text-white mt-0.5">
                  {telemetry?.crowd?.person_count ?? 0}
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-900 border border-white/5">
                <span className="text-[10px] uppercase font-mono text-slate-400">Heads</span>
                <p className="text-xl font-bold font-mono text-emerald-400 mt-0.5">
                  {telemetry?.crowd?.head_count ?? 0}
                </p>
              </div>

              <div className="p-2.5 rounded-xl bg-slate-900 border border-white/5">
                <span className="text-[10px] uppercase font-mono text-slate-400">Density</span>
                <p className="text-xl font-bold font-mono text-blue-400 mt-0.5">
                  {telemetry?.crowd?.density_value?.toFixed(2) ?? "0.00"}
                  <span className="text-[10px] font-normal text-slate-400">/m²</span>
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-400">Density Classification:</span>
              <StatusPill
                status={
                  telemetry?.crowd?.density_level?.toLowerCase() === "critical"
                    ? "critical"
                    : telemetry?.crowd?.density_level?.toLowerCase() === "high"
                    ? "warning"
                    : "normal"
                }
                label={telemetry?.crowd?.density_level ?? "LOW"}
              />
            </div>
          </div>

          {/* Active Tracks List (fall_tracks) */}
          <div className="rounded-2xl bg-[#14171A] border border-[#262A2E] p-5 shadow-xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <h3 className="text-sm font-bold text-white uppercase tracking-wider font-display">
                Active Track IDs
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                {activeTracks.length} In View
              </span>
            </div>

            <div className="overflow-y-auto max-h-56 divide-y divide-white/5 text-xs font-mono">
              {activeTracks.length === 0 ? (
                <div className="py-6 text-center text-slate-500 text-xs">
                  No active tracks detected in frame
                </div>
              ) : (
                activeTracks.map((track: any) => {
                  const isFall = track.status === "FALL";
                  return (
                    <div
                      key={track.track_id}
                      className="py-2.5 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 font-bold">ID #{track.track_id}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            isFall
                              ? "bg-red-500/20 text-red-400 border border-red-500/30"
                              : "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                          }`}
                        >
                          {track.status}
                        </span>
                      </div>
                      <span className="text-slate-400 text-[11px]">
                        {(track.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  );
                })
              )}
            </div>
            <p className="text-[10px] text-slate-500 font-sans border-t border-white/5 pt-2">
              Note: <code>fall_tracks</code> automatically resets when the stream ends.
            </p>
          </div>
        </div>
      </div>

      {/* 3. Station Spatial Overview & Zone Threshold Configuration */}
      <div className="rounded-2xl bg-[#14171A] border border-[#262A2E] p-5 sm:p-6 shadow-xl">
        <h3 className="text-base sm:text-lg font-bold text-white tracking-tight font-display mb-3">
          Station Spatial Overview
        </h3>
        <p className="text-xs text-slate-400 mb-6">Click any platform zone to inspect and adjust safety thresholds.</p>

        {/* Blueprint Layout */}
        <div className="w-full h-64 sm:h-80 rounded-2xl bg-slate-950/80 border border-white/10 relative p-4 flex flex-col justify-between overflow-hidden">
          <div className="absolute top-1/2 left-0 right-0 -translate-y-1/2 h-16 border-y-2 border-dashed border-slate-700/60 pointer-events-none flex items-center justify-center">
            <span className="text-[11px] font-mono text-slate-600 tracking-widest uppercase">
              ◄ Track 1 (Northbound) • Track 2 (Southbound) ►
            </span>
          </div>

          <div className="relative z-10 flex flex-wrap gap-4">
            {zones.slice(0, 3).map((z) => (
              <div
                key={z.id}
                onClick={() => handleSelectZone(z)}
                className={`p-3.5 rounded-xl border backdrop-blur-md cursor-pointer transition-all flex-1 min-w-[140px] ${
                  selectedZone?.id === z.id
                    ? "border-blue-500 bg-blue-600/20 shadow-[0_0_20px_rgba(59,130,246,0.3)]"
                    : "border-white/10 bg-slate-900/80 hover:border-white/30"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">{z.name}</span>
                  <StatusPill status={z.density_level} />
                </div>
                <div className="mt-2 text-xs text-slate-400 font-mono">
                  {z.current_occupancy} / {z.capacity} commuters
                </div>
              </div>
            ))}
          </div>

          <div className="relative z-10 flex flex-wrap gap-4">
            {zones.slice(3).map((z) => (
              <div
                key={z.id}
                onClick={() => handleSelectZone(z)}
                className={`p-3.5 rounded-xl border backdrop-blur-md cursor-pointer transition-all flex-1 min-w-[140px] ${
                  selectedZone?.id === z.id
                    ? "border-blue-500 bg-blue-600/20 shadow-[0_0_20px_rgba(59,130,246,0.3)]"
                    : "border-white/10 bg-slate-900/80 hover:border-white/30"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white">{z.name}</span>
                  <StatusPill status={z.density_level} />
                </div>
                <div className="mt-2 text-xs text-slate-400 font-mono">
                  {z.current_occupancy} / {z.capacity} commuters
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Threshold Editor Modal / Drawer */}
      {selectedZone && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md rounded-2xl bg-[#0F172A] border border-white/20 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">{selectedZone.name}</h3>
                <p className="text-xs text-slate-400">Adjust Occupancy Limits</p>
              </div>
              <button
                onClick={() => dispatch(closeZoneDrawer())}
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                <CustomIcon name="close" size={18} />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block text-slate-300 font-semibold mb-1">Max Safe Capacity:</label>
                <input
                  type="number"
                  value={editCapacity}
                  onChange={(e) => setEditCapacity(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-amber-400 font-semibold mb-1">Warning Threshold (Commuters):</label>
                <input
                  type="number"
                  value={editWarning}
                  onChange={(e) => setEditWarning(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-red-400 font-semibold mb-1">Critical Threshold (Commuters):</label>
                <input
                  type="number"
                  value={editCritical}
                  onChange={(e) => setEditCritical(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-white/10 text-white font-mono"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-white/10 flex justify-end gap-2">
              <CustomButton variant="outline" size="sm" onClick={() => dispatch(closeZoneDrawer())}>
                Cancel
              </CustomButton>
              <CustomButton
                variant="primary"
                size="sm"
                loading={isSaving}
                onClick={handleSaveThresholds}
              >
                Save Changes
              </CustomButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
