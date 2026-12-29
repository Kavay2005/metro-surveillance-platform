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

import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { Skeleton } from "../components/Skeleton";
import { StatusPill } from "../components/StatusPill";
import { Camera } from "../types/camera";
import { Zone } from "../types/zone";
import { API_BASE_URL } from "../utils/constants";
import { useAlarmSound } from "../hooks/useAlarmSound";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { selectZone, closeZoneDrawer } from "../slices/zoneSlice";

interface TrackTelemetry {
  camera_id?: number;
  track_id: number;
  status: "FALL" | "NOT_FALL" | string;
  confidence: number;
}

interface CrowdTelemetry {
  person_count: number;
  head_count: number;
  density_value: number;
  density_level: string;
}

interface LiveTelemetryResponse {
  crowd?: CrowdTelemetry;
  tracks?: TrackTelemetry[];
}

interface FeedTicketResponse {
  ticket: string;
}

interface ApiErrorShape {
  data?: {
    detail?: string;
  };
}

interface ZoneThresholdModalProps {
  zone: Zone;
  isSaving: boolean;
  onSave: (payload: { capacity: number; warning_threshold: number; critical_threshold: number }) => Promise<void>;
  onClose: () => void;
}

function ZoneThresholdModal({ zone, isSaving, onSave, onClose }: ZoneThresholdModalProps) {
  const [editCapacity, setEditCapacity] = useState<number>(zone.capacity);
  const [editWarning, setEditWarning] = useState<number>(zone.warning_threshold);
  const [editCritical, setEditCritical] = useState<number>(zone.critical_threshold);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSubmit = async () => {
    setSaveError(null);
    try {
      await onSave({
        capacity: Number(editCapacity),
        warning_threshold: Number(editWarning),
        critical_threshold: Number(editCritical),
      });
    } catch {
      setSaveError("Failed to update zone thresholds.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="zone-threshold-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80"
    >
      <div className="w-full max-w-md rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-[#262A2E] pb-3">
          <div className="min-w-0">
            <h3 id="zone-threshold-modal-title" className="text-base font-semibold text-[#EDEDEC] truncate">
              {zone.name}
            </h3>
            <p className="text-xs text-[#9BA1A6]">Adjust Zone Occupancy Limits</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close threshold dialog"
            className="p-1.5 rounded-sm text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23] transition-colors duration-100 cursor-pointer shrink-0"
          >
            <CustomIcon name="close" size={16} />
          </button>
        </div>

        {saveError && (
          <div className="p-2.5 rounded-sm bg-[#B91C1C]/15 border border-[#B91C1C] text-xs font-mono text-[#FCA5A5]">
            {saveError}
          </div>
        )}

        <div className="space-y-3.5 text-xs">
          <div>
            <label className="block text-[#EDEDEC] font-medium mb-1">
              Max Safe Capacity:
            </label>
            <input
              type="number"
              value={editCapacity}
              onChange={(e) => setEditCapacity(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-sm bg-[#0D0F11] border border-[#262A2E] text-[#EDEDEC] font-mono tabular-nums focus:outline-none focus:border-[#D94E1F]"
            />
          </div>

          <div>
            <label className="block text-[#FCD34D] font-medium mb-1">
              Warning Threshold (Personnel):
            </label>
            <input
              type="number"
              value={editWarning}
              onChange={(e) => setEditWarning(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-sm bg-[#0D0F11] border border-[#262A2E] text-[#EDEDEC] font-mono tabular-nums focus:outline-none focus:border-[#D94E1F]"
            />
          </div>

          <div>
            <label className="block text-[#FCA5A5] font-medium mb-1">
              Critical Threshold (Personnel):
            </label>
            <input
              type="number"
              value={editCritical}
              onChange={(e) => setEditCritical(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-sm bg-[#0D0F11] border border-[#262A2E] text-[#EDEDEC] font-mono tabular-nums focus:outline-none focus:border-[#D94E1F]"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[#262A2E] flex flex-wrap justify-end gap-2">
          <CustomButton variant="outline" size="sm" onClick={onClose}>
            Cancel
          </CustomButton>
          <CustomButton
            variant="primary"
            size="sm"
            loading={isSaving}
            onClick={handleSubmit}
          >
            Save Changes
          </CustomButton>
        </div>
      </div>
    </div>
  );
}

interface CameraFeedTileProps {
  camera: Camera;
  isSelected: boolean;
  onSelect: (cameraId: number) => void;
}

function CameraFeedTile({ camera, isSelected, onSelect }: CameraFeedTileProps) {
  const [ticketState, setTicketState] = useState<{ cameraId: number; ticket: string } | null>(null);
  const [streamError, setStreamError] = useState<boolean>(true);
  const [tileTs, setTileTs] = useState<number>(() => Date.now());
  const [tileFeedback, setTileFeedback] = useState<string | null>(null);
  const ticketRef = React.useRef<string | null>(null);

  const [startStream, { isLoading: isStarting }] = useStartStreamMutation();
  const [stopStream, { isLoading: isStopping }] = useStopStreamMutation();
  const [createFeedTicket] = useCreateFeedTicketMutation();

  const isStreaming = Boolean(camera.is_streaming);
  const activeTileTicket =
    isStreaming && ticketState?.cameraId === camera.id ? ticketState.ticket : null;
  const showStreamError = !isStreaming || streamError;

  React.useEffect(() => {
    let cancelled = false;
    if (!isStreaming) {
      ticketRef.current = null;
      return;
    }
    if (ticketRef.current) {
      return;
    }
    createFeedTicket({ cameraId: camera.id })
      .unwrap()
      .then((res: FeedTicketResponse) => {
        if (!cancelled && res?.ticket) {
          ticketRef.current = res.ticket;
          setTicketState({ cameraId: camera.id, ticket: res.ticket });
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
      const res = (await createFeedTicket({ cameraId: camera.id }).unwrap()) as FeedTicketResponse;
      ticketRef.current = res.ticket;
      setTicketState({ cameraId: camera.id, ticket: res.ticket });
      setStreamError(true);
      setTileTs(Date.now());
      onSelect(camera.id);
    } catch (err: unknown) {
      const apiErr = err as ApiErrorShape;
      setTileFeedback(apiErr?.data?.detail || "Unable to connect saved source.");
    }
  };

  const handleStop = async () => {
    setTileFeedback(null);
    try {
      await stopStream(camera.id).unwrap();
      ticketRef.current = null;
      setTicketState(null);
      setStreamError(true);
    } catch (err: unknown) {
      const apiErr = err as ApiErrorShape;
      setTileFeedback(apiErr?.data?.detail || "Failed to stop camera.");
    }
  };

  const handleRetryTicket = async () => {
    setTileFeedback(null);
    try {
      const res = (await createFeedTicket({ cameraId: camera.id }).unwrap()) as FeedTicketResponse;
      ticketRef.current = res.ticket;
      setTicketState({ cameraId: camera.id, ticket: res.ticket });
      setStreamError(true);
      setTileTs(Date.now());
    } catch (err: unknown) {
      const apiErr = err as ApiErrorShape;
      setTileFeedback(apiErr?.data?.detail || "Camera is not streaming.");
    }
  };

  return (
    <div
      className={`rounded-sm bg-[#0D0F11] border p-3 space-y-2.5 min-w-0 transition-colors duration-100 ${
        isSelected ? "border-[#D94E1F]" : "border-[#262A2E]"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => onSelect(camera.id)}
          className="text-left min-w-0 cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-none shrink-0 ${
                !showStreamError ? "bg-[#15803D]" : "bg-[#B45309]"
              }`}
            />
            <span className="text-xs font-semibold text-[#EDEDEC] truncate">
              {camera.name}
            </span>
            <span className="text-[10px] font-mono tabular-nums text-[#9BA1A6] shrink-0">
              #{camera.id}
            </span>
          </div>
          <p className="text-[10px] font-mono text-[#6E7681] truncate mt-0.5">
            {camera.masked_source || "No URL in Settings"}
          </p>
        </button>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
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

      <div className="w-full aspect-video rounded-sm bg-[#0A0C0E] border border-[#262A2E] relative overflow-hidden flex items-center justify-center">
        {activeTileTicket && (
          <img
            src={`${API_BASE_URL}/streams/${camera.id}/feed?ticket=${encodeURIComponent(activeTileTicket)}&t=${tileTs}`}
            alt={`Live feed ${camera.name}`}
            className={`w-full h-full object-contain ${
              showStreamError ? "opacity-0 absolute inset-0" : "opacity-100"
            }`}
            onLoad={() => setStreamError(false)}
            onError={() => setStreamError(true)}
          />
        )}
        {showStreamError && (
          <div className="relative z-10 text-center p-3 text-[#9BA1A6]">
            <CustomIcon name="video" size={26} className="mx-auto mb-1.5 text-[#6E7681]" />
            <p className="text-[11px] font-mono tabular-nums">
              {isStreaming ? "Loading live frames..." : "Camera Offline"}
            </p>
          </div>
        )}
      </div>

      {tileFeedback && (
        <p className="text-[11px] font-mono text-[#FCA5A5] break-words">{tileFeedback}</p>
      )}
    </div>
  );
}

export default function Zones() {
  const dispatch = useAppDispatch();
  const {
    data: zones = [],
    isLoading: isZonesLoading,
    isError: isZonesError,
    refetch: refetchZones,
  } = useGetZonesQuery(undefined);
  const {
    data: cameras = [],
    isError: isCamerasError,
    refetch: refetchCameras,
  } = useGetCamerasQuery(undefined);
  const selectedZoneId = useAppSelector((state) => state.zone.selectedZoneId);
  const selectedZone = zones.find((z) => z.id === selectedZoneId) || null;

  // Active stream state (supports dynamic ngrok / cloudflared tunnel URLs)
  const [activeCameraId, setActiveCameraId] = useState<number>(1);
  const [sessionTimestamp, setSessionTimestamp] = useState<number>(() => Date.now());
  const [streamError, setStreamError] = useState<boolean>(true);
  const [feedRequested, setFeedRequested] = useState<boolean>(false);
  const [feedTicket, setFeedTicket] = useState<{ cameraId: number; ticket: string } | null>(null);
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
  const {
    data: telemetryRaw,
    isLoading: isTelemetryLoading,
    isError: isTelemetryError,
    refetch: refetchTelemetry,
  } = useGetLiveTelemetryQuery(activeCameraId, {
    pollingInterval: 5000,
  });
  const telemetry = telemetryRaw as LiveTelemetryResponse | undefined;

  const [updateThresholds, { isLoading: isSaving }] = useUpdateZoneThresholdsMutation();

  const handleSelectZone = (zone: Zone) => {
    dispatch(selectZone(zone.id));
  };

  const handleSaveThresholds = async (payload: {
    capacity: number;
    warning_threshold: number;
    critical_threshold: number;
  }) => {
    if (!selectedZone) return;
    await updateThresholds({
      zoneId: selectedZone.id,
      data: payload,
    }).unwrap();
    dispatch(closeZoneDrawer());
  };

  const isCloudDashboard =
    typeof window !== "undefined" &&
    window.location.hostname !== "localhost" &&
    window.location.hostname !== "127.0.0.1";

  const isPrivateLanUrl =
    /^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|192\.0\.0\.|127\.0\.0\.1|localhost)/i.test(
      cameraUrlInput.trim()
    );

  React.useEffect(() => {
    let cancelled = false;
    const currentCam = cameras.find((c) => c.id === activeCameraId);
    const isStreaming = Boolean(currentCam?.is_streaming);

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
    }

    if (isStreaming) {
      createFeedTicket({ cameraId: activeCameraId })
        .unwrap()
        .then((result: FeedTicketResponse) => {
          if (!cancelled && result?.ticket) {
            activeTicketCameraRef.current = activeCameraId;
            feedTicketRef.current = result.ticket;
            setFeedTicket({ cameraId: activeCameraId, ticket: result.ticket });
            setFeedRequested(true);
          }
        })
        .catch(() => {
          if (!cancelled) setStreamError(true);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [activeCameraId, cameras, createFeedTicket]);

  const handleConnectStreamUrl = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl !== undefined ? overrideUrl : cameraUrlInput).trim();
    try {
      setStreamFeedback("Connecting...");
      await startStream({ cameraId: activeCameraId, cameraUrl: targetUrl || undefined }).unwrap();
      const ticketResult = (await createFeedTicket({
        cameraId: activeCameraId,
      }).unwrap()) as FeedTicketResponse;
      activeTicketCameraRef.current = activeCameraId;
      feedTicketRef.current = ticketResult.ticket;
      setFeedTicket({ cameraId: activeCameraId, ticket: ticketResult.ticket });
      setFeedRequested(true);
      setStreamError(true);
      setSessionTimestamp(Date.now());
      setStreamFeedback("Connected");
      refetchTelemetry();
      setTimeout(() => setStreamFeedback(null), 3000);
    } catch (err: unknown) {
      const apiErr = err as ApiErrorShape;
      setStreamFeedback(
        apiErr?.data?.detail || "Failed to connect. Check the source URL and backend logs."
      );
      setTimeout(() => setStreamFeedback(null), 6000);
    }
  };

  const handleReconnect = async () => {
    try {
      const ticketResult = (await createFeedTicket({
        cameraId: activeCameraId,
      }).unwrap()) as FeedTicketResponse;
      activeTicketCameraRef.current = activeCameraId;
      feedTicketRef.current = ticketResult.ticket;
      setFeedTicket({ cameraId: activeCameraId, ticket: ticketResult.ticket });
      setFeedRequested(true);
      setStreamError(true);
      setSessionTimestamp(Date.now());
      refetchTelemetry();
    } catch (err: unknown) {
      const apiErr = err as ApiErrorShape;
      setStreamError(true);
      setStreamFeedback(apiErr?.data?.detail || "Stream is not running. Click Connect first.");
    }
  };

  const handleStartAll = async () => {
    setBatchFeedback(null);
    try {
      const res = (await startAllStreams(undefined).unwrap()) as {
        started?: number[];
        failed?: Array<{ camera_id: number }>;
      };
      const startedCount = res?.started?.length || 0;
      const failedCount = res?.failed?.length || 0;
      setBatchFeedback(
        failedCount > 0
          ? `Started ${startedCount}, ${failedCount} failed (check Settings URLs).`
          : `Started ${startedCount} configured camera(s).`
      );
      refetchTelemetry();
    } catch (err: unknown) {
      const apiErr = err as ApiErrorShape;
      setBatchFeedback(apiErr?.data?.detail || "Batch start failed.");
    }
  };

  const handleStopAll = async () => {
    setBatchFeedback(null);
    try {
      await stopAllStreams(undefined).unwrap();
      setBatchFeedback("Stopped all active streams.");
      refetchTelemetry();
    } catch (err: unknown) {
      const apiErr = err as ApiErrorShape;
      setBatchFeedback(apiErr?.data?.detail || "Failed to stop streams.");
    }
  };

  const activeTicket =
    feedTicket && feedTicket.cameraId === activeCameraId ? feedTicket.ticket : null;
  const activeTracks: TrackTelemetry[] = telemetry?.tracks || [];
  const fallCountInTracks = activeTracks.filter((t) => t.status === "FALL").length;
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
  const hasApiError = isZonesError || isCamerasError || isTelemetryError;

  const handleRetryApis = () => {
    if (isZonesError) refetchZones();
    if (isCamerasError) refetchCameras();
    if (isTelemetryError) refetchTelemetry();
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#262A2E] pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-mono tabular-nums text-[#D94E1F] uppercase tracking-wider">
              [02] OPTICAL STREAM & ZONE TELEMETRY
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold text-[#EDEDEC] tracking-tight">
            24/7 Optical Stream Ingestion
          </h1>
          <p className="text-xs text-[#9BA1A6] mt-1">
            Manage camera IPs/RTSP URLs in{" "}
            <Link to="/settings" className="text-[#D94E1F] hover:underline font-mono">
              Settings
            </Link>{" "}
            and monitor single or multi-camera feeds below.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
          <div className="inline-flex rounded-sm bg-[#14171A] border border-[#262A2E] p-0.5 text-xs font-mono">
            <button
              type="button"
              onClick={() => setViewMode("grid")}
              className={`px-2.5 py-1 rounded-sm transition-colors duration-100 cursor-pointer ${
                viewMode === "grid" ? "bg-[#D94E1F] text-[#EDEDEC]" : "text-[#9BA1A6] hover:text-[#EDEDEC]"
              }`}
            >
              All Feeds ({cameras.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode("single")}
              className={`px-2.5 py-1 rounded-sm transition-colors duration-100 cursor-pointer ${
                viewMode === "single" ? "bg-[#D94E1F] text-[#EDEDEC]" : "text-[#9BA1A6] hover:text-[#EDEDEC]"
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

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-xs text-[#9BA1A6] font-mono shrink-0">Inspect:</span>
            <select
              value={activeCameraId}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                setActiveCameraId(nextId);
                setSessionTimestamp(Date.now());
                activeTicketCameraRef.current = null;
                feedTicketRef.current = null;
                setFeedTicket(null);
                setFeedRequested(false);
                setStreamError(true);
              }}
              aria-label="Select active optical camera feed"
              className="w-full sm:w-auto min-w-0 px-2.5 py-1.5 rounded-sm bg-[#14171A] border border-[#262A2E] text-[#EDEDEC] text-xs font-mono tabular-nums focus:outline-none focus:border-[#D94E1F]"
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
        <div className="px-3 py-2 rounded-sm bg-[#14171A] border border-[#262A2E] text-xs font-mono text-[#EDEDEC]">
          {batchFeedback}
        </div>
      )}

      {/* API Error Banner */}
      {hasApiError && (
        <div
          role="alert"
          className="rounded-sm bg-[#14171A] border border-[#B91C1C] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <CustomIcon name="alert_triangle" size={18} className="text-[#FCA5A5] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-[#EDEDEC]">
                Camera or zone telemetry endpoint error
              </p>
              <p className="text-xs font-mono text-[#9BA1A6] mt-0.5">
                Unable to synchronize live telemetry snapshot or zone definitions.
              </p>
            </div>
          </div>
          <CustomButton variant="outline" size="sm" icon="refresh" onClick={handleRetryApis}>
            Retry Sync
          </CustomButton>
        </div>
      )}

      {/* Critical Fall Alert Banner if Active Fall Detected */}
      {fallCountInTracks > 0 && (
        <div
          role="alert"
          className="rounded-sm bg-[#14171A] border border-[#B91C1C] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="p-2 rounded-sm bg-[#B91C1C]/20 text-[#FCA5A5] border border-[#B91C1C] shrink-0">
              <CustomIcon name="alert_triangle" size={20} />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-semibold text-[#EDEDEC] uppercase tracking-wider font-mono tabular-nums">
                Emergency Fall Event Active ({fallCountInTracks} Confirmed)
              </h4>
              <p className="text-xs text-[#FCA5A5] mt-0.5">
                Track ID confirmed in FALL state. Database event recorded and dispatch alerted.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-sm bg-[#B91C1C] text-[#EDEDEC] font-mono text-xs font-semibold self-start sm:self-center shrink-0">
            CRITICAL
          </span>
        </div>
      )}

      {/* Asymmetric 8/4 Grid: Live Video Feed & Active Telemetry Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 Cols: Multi-Camera Grid or Single Camera MJPEG Stream */}
        <div className="lg:col-span-8 rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-5 flex flex-col justify-between min-w-0">
          {viewMode === "grid" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262A2E] pb-3">
                <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC]">
                  Multi-Camera Vision Wall ({cameras.length} Registered)
                </h3>
                <Link to="/settings" className="text-xs font-mono text-[#D94E1F] hover:underline">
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
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3 border-b border-[#262A2E] pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-2 h-2 rounded-none shrink-0 ${
                  !streamError ? "bg-[#15803D]" : "bg-[#B45309]"
                }`}
              />
              <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC] truncate">
                Optical Ingress Feed (MJPEG Stream)
              </h3>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <span className="text-xs font-mono tabular-nums text-[#9BA1A6]">
                Camera #{activeCameraId} : {!streamError ? "LIVE INFERENCE" : "STANDBY / RECONNECTING"}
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
          <div className="mb-3 p-2.5 sm:p-3 rounded-sm bg-[#0D0F11] border border-[#262A2E] space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0 w-full">
                <span className="text-[11px] font-mono text-[#9BA1A6] whitespace-nowrap shrink-0">
                  TUNNEL / SOURCE URL:
                </span>
                <input
                  type="text"
                  value={cameraUrlInput}
                  onChange={(e) => setCameraUrlInput(e.target.value)}
                  placeholder="https://your-tunnel.trycloudflare.com/video or 0"
                  aria-label="Tunnel or camera source URL"
                  className="w-full min-w-0 flex-1 px-2.5 py-1.5 text-xs font-mono bg-[#14171A] border border-[#262A2E] text-[#EDEDEC] rounded-sm focus:outline-none focus:border-[#D94E1F]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setCameraUrlInput("0");
                    handleConnectStreamUrl("0");
                  }}
                  className="px-2.5 py-1.5 text-[11px] font-mono rounded-sm bg-[#1A1E23] text-[#EDEDEC] border border-[#262A2E] hover:bg-[#262A2E] transition-colors duration-100 cursor-pointer"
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
                  <span className="text-[11px] font-mono text-[#86EFAC] break-words">
                    {streamFeedback}
                  </span>
                )}
              </div>
            </div>
            {isCloudDashboard && isPrivateLanUrl && (
              <p className="text-[11px] font-mono text-[#FCD34D] break-words">
                Private LAN IP detected. Render cannot reach this address directly. Run cloudflared on a device on the camera network and paste its public HTTPS tunnel URL.
              </p>
            )}
          </div>

          {/* Video Player Box (Firefox MJPEG opacity-0 fix preserved) */}
          <div className="w-full aspect-video rounded-sm bg-[#0D0F11] border border-[#262A2E] relative overflow-hidden flex items-center justify-center">
            {feedRequested && activeTicket && (
              <img
                src={`${API_BASE_URL}/streams/${activeCameraId}/feed?ticket=${encodeURIComponent(activeTicket)}&t=${sessionTimestamp}`}
                alt="Live AI Annotated Camera Stream"
                className={`w-full h-full object-contain ${
                  streamError ? "opacity-0 absolute inset-0" : "opacity-100"
                }`}
                onLoad={() => setStreamError(false)}
                onError={() => {
                  setStreamError(true);
                }}
              />
            )}

            {streamError && (
              <div className="relative z-10 text-center p-4 sm:p-6 text-[#9BA1A6] max-w-md">
                <CustomIcon name="video" size={36} className="mx-auto mb-3 text-[#6E7681]" />
                <p className="text-xs sm:text-sm font-semibold text-[#EDEDEC] font-mono tabular-nums">
                  Awaiting Backend Vision Stream (Camera #{activeCameraId})
                </p>
                <p className="text-xs text-[#9BA1A6] mt-1 mb-4">
                  The feed is managed by the FastAPI backend pipeline. Ensure the backend is running and the optical source is reachable via local device index or a public HTTPS Cloudflare Tunnel URL.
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
              <div className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-sm bg-[#0D0F11]/90 border border-[#262A2E] text-[10px] sm:text-[11px] font-mono tabular-nums text-[#86EFAC]">
                [LIVE] VISION PIPELINE ACTIVE
              </div>
            )}
          </div>
            </>
          )}
        </div>

        {/* Right 4 Cols: Live Snapshot & Fall Tracks Table */}
        <div className="lg:col-span-4 space-y-5 min-w-0">
          {/* Real-time Density Telemetry */}
          <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-5 space-y-4">
            <h3 className="text-xs sm:text-sm font-semibold text-[#EDEDEC] uppercase tracking-wider font-mono border-b border-[#262A2E] pb-2">
              Crowd Density Telemetry
            </h3>

            {isTelemetryLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2" role="status" aria-label="Loading live telemetry">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-sm bg-[#0D0F11] border border-[#262A2E] min-w-0">
                  <span className="text-[10px] uppercase font-mono text-[#9BA1A6]">Persons</span>
                  <p className="text-lg sm:text-xl font-semibold font-mono tabular-nums text-[#EDEDEC] mt-0.5">
                    {telemetry?.crowd?.person_count ?? 0}
                  </p>
                </div>

                <div className="p-2.5 rounded-sm bg-[#0D0F11] border border-[#262A2E] min-w-0">
                  <span className="text-[10px] uppercase font-mono text-[#9BA1A6]">Heads</span>
                  <p className="text-lg sm:text-xl font-semibold font-mono tabular-nums text-[#86EFAC] mt-0.5">
                    {telemetry?.crowd?.head_count ?? 0}
                  </p>
                </div>

                <div className="p-2.5 rounded-sm bg-[#0D0F11] border border-[#262A2E] min-w-0">
                  <span className="text-[10px] uppercase font-mono text-[#9BA1A6]">Density</span>
                  <p className="text-lg sm:text-xl font-semibold font-mono tabular-nums text-[#93C5FD] mt-0.5">
                    {telemetry?.crowd?.density_value?.toFixed(2) ?? "0.00"}
                    <span className="text-[10px] font-normal text-[#9BA1A6]">/m²</span>
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
              <span className="text-[#9BA1A6]">Density Classification:</span>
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
          <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#262A2E] pb-2">
              <h3 className="text-xs sm:text-sm font-semibold text-[#EDEDEC] uppercase tracking-wider font-mono">
                Active Track IDs
              </h3>
              <span className="text-[11px] font-mono tabular-nums text-[#9BA1A6]">
                {activeTracks.length} In View
              </span>
            </div>

            <div className="overflow-y-auto max-h-56 divide-y divide-[#262A2E] text-xs font-mono tabular-nums">
              {isTelemetryLoading ? (
                <div className="space-y-2 py-2" role="status" aria-label="Loading active track IDs">
                  <Skeleton className="h-7 w-full" />
                  <Skeleton className="h-7 w-full" />
                  <Skeleton className="h-7 w-full" />
                </div>
              ) : activeTracks.length === 0 ? (
                <div className="py-6 text-center text-[#6E7681] text-xs">
                  No active tracks detected in frame
                </div>
              ) : (
                activeTracks.map((track) => {
                  const isFall = track.status === "FALL";
                  return (
                    <div
                      key={track.track_id}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-[#EDEDEC] font-semibold">ID #{track.track_id}</span>
                        <span
                          className={`px-2 py-0.5 rounded-sm text-[10px] font-semibold border ${
                            isFall
                              ? "bg-[#B91C1C]/15 text-[#FCA5A5] border-[#B91C1C]"
                              : "bg-[#0F52BA]/15 text-[#93C5FD] border-[#0F52BA]"
                          }`}
                        >
                          {track.status}
                        </span>
                      </div>
                      <span className="text-[#9BA1A6] text-[11px] shrink-0">
                        {(track.confidence * 100).toFixed(0)}%
                      </span>
                    </div>
                  );
                })
              )}
            </div>
            <p className="text-[10px] text-[#6E7681] border-t border-[#262A2E] pt-2">
              Note: <code>fall_tracks</code> automatically resets when the stream ends.
            </p>
          </div>
        </div>
      </div>

      {/* Facility Zone Matrix & Zone Threshold Configuration */}
      <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 min-w-0">
        <div className="mb-4 border-b border-[#262A2E] pb-3">
          <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC] tracking-tight">
            Facility Zone Matrix
          </h3>
          <p className="text-xs text-[#9BA1A6] mt-0.5">
            Select a monitored zone to inspect and adjust capacity thresholds.
          </p>
        </div>

        {/* Schematic Grid Layout */}
        <div className="w-full min-h-[14rem] rounded-sm bg-[#0D0F11] border border-[#262A2E] p-3 sm:p-4 flex flex-col justify-between gap-4">
          {isZonesLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" role="status" aria-label="Loading facility zones">
              {[0, 1, 2].map((idx) => (
                <Skeleton key={idx} className="h-20 w-full" />
              ))}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {zones.slice(0, 3).map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => handleSelectZone(z)}
                    className={`p-3.5 rounded-sm border text-left transition-colors duration-100 cursor-pointer w-full min-w-0 ${
                      selectedZone?.id === z.id
                        ? "border-[#D94E1F] bg-[#D94E1F]/10"
                        : "border-[#262A2E] bg-[#14171A] hover:border-[#6E7681]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="text-xs font-semibold text-[#EDEDEC] truncate">{z.name}</span>
                      <StatusPill status={z.density_level} />
                    </div>
                    <div className="mt-2 text-xs text-[#9BA1A6] font-mono tabular-nums">
                      {z.current_occupancy} / {z.capacity} personnel
                    </div>
                  </button>
                ))}
              </div>

              <div className="py-2 border-y border-dashed border-[#262A2E] flex items-center justify-center text-center">
                <span className="text-[10px] sm:text-[11px] font-mono text-[#6E7681] tracking-wider uppercase break-words">
                  Primary Optical Corridor | Camera-to-Zone Mapping
                </span>
              </div>

              {zones.length > 3 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {zones.slice(3).map((z) => (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => handleSelectZone(z)}
                      className={`p-3.5 rounded-sm border text-left transition-colors duration-100 cursor-pointer w-full min-w-0 ${
                        selectedZone?.id === z.id
                          ? "border-[#D94E1F] bg-[#D94E1F]/10"
                          : "border-[#262A2E] bg-[#14171A] hover:border-[#6E7681]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="text-xs font-semibold text-[#EDEDEC] truncate">{z.name}</span>
                        <StatusPill status={z.density_level} />
                      </div>
                      <div className="mt-2 text-xs text-[#9BA1A6] font-mono tabular-nums">
                        {z.current_occupancy} / {z.capacity} personnel
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Threshold Editor Modal */}
      {selectedZone && (
        <ZoneThresholdModal
          key={selectedZone.id}
          zone={selectedZone}
          isSaving={isSaving}
          onSave={handleSaveThresholds}
          onClose={() => dispatch(closeZoneDrawer())}
        />
      )}
    </div>
  );
}
