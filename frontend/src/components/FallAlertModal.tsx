import React from "react";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { closeFallModal } from "../slices/alertSlice";
import { useAcknowledgeAlertMutation, useMarkFalseAlarmMutation } from "../api/alertApi";
import { CustomIcon } from "./CustomIcon";
import { CustomButton } from "./CustomButton";

export interface FallAlertModalProps {
  className?: string;
}

export function FallAlertModal({ className = "" }: FallAlertModalProps) {
  const dispatch = useAppDispatch();
  const isOpen = useAppSelector((state) => state.alert.isFallModalOpen);
  const alert = useAppSelector((state) => state.alert.fallModalAlert);

  const [acknowledgeAlert, { isLoading: isAckLoading }] = useAcknowledgeAlertMutation();
  const [markFalseAlarm, { isLoading: isFalseLoading }] = useMarkFalseAlarmMutation();

  if (!isOpen || !alert) return null;

  const handleAcknowledge = async () => {
    try {
      await acknowledgeAlert({ alertId: alert.id, operatorName: "Console Operator" }).unwrap();
      dispatch(closeFallModal());
    } catch (err) {
      console.error("Failed to acknowledge alert:", err);
    }
  };

  const handleFalseAlarm = async () => {
    try {
      await markFalseAlarm({ alertId: alert.id, operatorName: "Console Operator" }).unwrap();
      dispatch(closeFallModal());
    } catch (err) {
      console.error("Failed to mark false alarm:", err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fade-in">
      <div
        className={`w-full max-w-xl rounded-3xl bg-[#0F172A] border border-red-500/50 shadow-[0_0_50px_rgba(239,68,68,0.35)] overflow-hidden flex flex-col ${className}`}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-red-950/60 border-b border-red-500/30 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-red-600/30 text-red-400 border border-red-500/40">
              <CustomIcon name="alert_triangle" size={20} className="animate-bounce" />
            </span>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white uppercase tracking-tight font-display">
                Emergency Fall Event Detected
              </h3>
              <p className="text-xs text-red-300 font-mono">
                Incident ID: #{alert.id} • {new Date(alert.timestamp).toLocaleTimeString()}
              </p>
            </div>
          </div>

          <button
            onClick={() => dispatch(closeFallModal())}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <CustomIcon name="close" size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5">
          {/* Simulated CCTV snapshot with AI bounding box */}
          <div className="relative w-full h-48 sm:h-56 rounded-2xl bg-slate-900 border border-white/10 overflow-hidden flex items-center justify-center">
            {/* Grid overlay */}
            <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#38bdf8_1px,transparent_1px)] [background-size:16px_16px]" />

            <div className="relative z-10 text-center p-4">
              <div className="inline-block p-4 rounded-full bg-red-600/20 border border-red-500/40 mb-2">
                <CustomIcon name="video" size={32} className="text-red-400" />
              </div>
              <p className="text-xs sm:text-sm font-semibold text-slate-300 font-mono">
                {alert.camera_id || "CAM-P1-02"} • PLATFORM EDGE FEED
              </p>
              <div className="mt-2 inline-block px-3 py-1 rounded-full bg-red-600/40 border border-red-500 text-xs font-bold text-red-200">
                AI Confidence: {(alert.confidence * 100).toFixed(1)}%
              </div>
            </div>

            {/* Live Indicator */}
            <div className="absolute top-3 left-3 flex items-center gap-2 px-2.5 py-1 rounded-md bg-black/70 backdrop-blur-sm border border-white/10 text-[10px] font-mono text-red-400">
              REC • LIVE INCIDENT
            </div>
          </div>

          {/* Incident Details Card */}
          <div className="p-4 rounded-xl bg-slate-900/80 border border-white/5 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Location:</span>
              <span className="font-semibold text-white">
                {alert.zone_id ? `Platform Zone ${alert.zone_id}` : "Central Platform Track Edge"}
              </span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Detection Model:</span>
              <span className="font-semibold text-white">Neural Pose Fall Detector v2</span>
            </div>
            <div className="flex justify-between text-xs">
              <span className="text-slate-400">Confirmation Window:</span>
              <span className="font-semibold text-emerald-400">3 Consecutive Frames Verified</span>
            </div>
            <div className="flex justify-between text-xs pt-1 border-t border-white/5">
              <span className="text-slate-400">Message:</span>
              <span className="font-medium text-red-300 text-right">{alert.message}</span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-slate-950/80 border-t border-white/10 flex flex-wrap items-center justify-end gap-3">
          <CustomButton
            variant="outline"
            onClick={handleFalseAlarm}
            loading={isFalseLoading}
            size="sm"
          >
            Mark False Alarm
          </CustomButton>

          <CustomButton
            variant="danger"
            icon="check"
            onClick={handleAcknowledge}
            loading={isAckLoading}
            size="md"
          >
            Acknowledge & Dispatch
          </CustomButton>
        </div>
      </div>
    </div>
  );
}
