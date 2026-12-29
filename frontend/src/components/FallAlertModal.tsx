import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { closeFallModal } from "../slices/alertSlice";
import { useAcknowledgeAlertMutation, useMarkFalseAlarmMutation } from "../api/alertApi";
import { CustomIcon } from "./CustomIcon";
import { CustomButton } from "./CustomButton";

export interface FallAlertModalProps {
  /** Optional utility class overrides for the dialog panel */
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
    } catch (err: unknown) {
      console.error("Failed to acknowledge alert:", err);
    }
  };

  const handleFalseAlarm = async () => {
    try {
      await markFalseAlarm({ alertId: alert.id, operatorName: "Console Operator" }).unwrap();
      dispatch(closeFallModal());
    } catch (err: unknown) {
      console.error("Failed to mark false alarm:", err);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fall-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80"
    >
      <div
        className={`w-full max-w-xl rounded-sm bg-[#14171A] border border-[#B91C1C] overflow-hidden flex flex-col min-w-0 ${className}`}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#0D0F11] border-b border-[#262A2E] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="p-2 rounded-sm bg-[#B91C1C]/15 text-[#FCA5A5] border border-[#B91C1C] shrink-0">
              <CustomIcon name="alert_triangle" size={18} />
            </span>
            <div className="min-w-0">
              <h3
                id="fall-modal-title"
                className="text-sm sm:text-base font-semibold text-[#EDEDEC] uppercase tracking-tight truncate"
              >
                Emergency Fall Event Detected
              </h3>
              <p className="text-[11px] text-[#FCA5A5] font-mono tabular-nums truncate">
                Incident ID: #{alert.id} | {new Date(alert.timestamp).toLocaleTimeString()}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dispatch(closeFallModal())}
            aria-label="Close incident dialog"
            className="p-1.5 rounded-sm text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23] border border-transparent hover:border-[#262A2E] transition-colors duration-100 cursor-pointer shrink-0"
          >
            <CustomIcon name="close" size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 space-y-4">
          {/* Optical Feed Snapshot Frame */}
          <div className="relative w-full h-44 sm:h-52 rounded-sm bg-[#0D0F11] border border-[#262A2E] overflow-hidden flex items-center justify-center">
            <div className="relative z-10 text-center p-4 min-w-0">
              <div className="inline-flex p-3 rounded-sm bg-[#B91C1C]/15 border border-[#B91C1C] mb-2">
                <CustomIcon name="video" size={28} className="text-[#FCA5A5]" />
              </div>
              <p className="text-xs sm:text-sm font-medium text-[#EDEDEC] font-mono tabular-nums break-words">
                {alert.camera_id || "CAM-Z1-02"} : OPTICAL SAFETY FEED
              </p>
              <div className="mt-2 inline-block px-2.5 py-1 rounded-sm bg-[#B91C1C]/15 border border-[#B91C1C] text-[11px] font-mono tabular-nums font-semibold text-[#FCA5A5]">
                AI Confidence: {(alert.confidence * 100).toFixed(1)}%
              </div>
            </div>

            {/* Live Indicator */}
            <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-[#14171A] border border-[#262A2E] text-[10px] font-mono tabular-nums text-[#FCA5A5]">
              REC | LIVE INCIDENT
            </div>
          </div>

          {/* Incident Details Card */}
          <div className="p-3.5 sm:p-4 rounded-sm bg-[#0D0F11] border border-[#262A2E] space-y-2 text-xs">
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-[#9BA1A6]">Location:</span>
              <span className="font-medium text-[#EDEDEC] font-mono tabular-nums">
                {alert.zone_id ? `Zone ${alert.zone_id}` : "Monitored Safety Zone Edge"}
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-[#9BA1A6]">Detection Model:</span>
              <span className="font-medium text-[#EDEDEC] font-mono">
                Neural Pose Fall Detector v2
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-2">
              <span className="text-[#9BA1A6]">Confirmation Window:</span>
              <span className="font-medium text-[#86EFAC] font-mono tabular-nums">
                3 Consecutive Frames Verified
              </span>
            </div>
            <div className="flex flex-wrap justify-between gap-2 pt-2 border-t border-[#262A2E]">
              <span className="text-[#9BA1A6]">Message:</span>
              <span className="font-medium text-[#FCA5A5] sm:text-right break-words">
                {alert.message}
              </span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#0D0F11] border-t border-[#262A2E] flex flex-wrap items-center justify-end gap-2.5">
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
