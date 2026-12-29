import { CustomIcon } from "./CustomIcon";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { dismissCriticalAlert, openFallModal } from "../slices/alertSlice";
import { Alert } from "../types/alert";

export interface CriticalAlertBannerProps {
  /** Optional explicit alert override; falls back to active Redux critical alert */
  alert?: Alert | null;
}

export function CriticalAlertBanner({ alert }: CriticalAlertBannerProps) {
  const dispatch = useAppDispatch();
  const activeCriticalAlert = useAppSelector((state) => state.alert.activeCriticalAlert);
  const dismissedAlertIds = useAppSelector((state) => state.alert.dismissedAlertIds);

  const currentAlert = alert || activeCriticalAlert;

  if (!currentAlert || dismissedAlertIds.includes(currentAlert.id)) {
    return null;
  }

  const isFall = currentAlert.alert_type === "FALL_DETECTED";

  return (
    <div
      role="alert"
      className="w-full mb-6 rounded-sm bg-[#14171A] border border-[#B91C1C] p-3.5 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 min-w-0"
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-sm bg-[#B91C1C]/15 border border-[#B91C1C] flex items-center justify-center shrink-0 text-[#FCA5A5]">
          <CustomIcon name="alert_triangle" size={18} />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-sm bg-[#B91C1C] text-[#EDEDEC] uppercase tracking-wider">
              {isFall ? "FALL DETECTED" : "CRITICAL ALERT"}
            </span>
            <span className="text-[11px] text-[#9BA1A6] font-mono tabular-nums">
              {new Date(currentAlert.timestamp).toLocaleTimeString()}
            </span>
          </div>
          <p className="text-xs sm:text-sm font-medium text-[#EDEDEC] mt-1 break-words">
            {currentAlert.message}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
        <button
          type="button"
          onClick={() => dispatch(openFallModal(currentAlert))}
          className="px-3 py-1.5 rounded-sm bg-[#B91C1C] hover:bg-[#991B1B] text-[#EDEDEC] text-xs font-medium transition-colors duration-100 cursor-pointer"
        >
          View Incident
        </button>

        <button
          type="button"
          onClick={() => dispatch(dismissCriticalAlert(currentAlert.id))}
          title="Dismiss Banner"
          aria-label="Dismiss critical alert banner"
          className="p-1.5 rounded-sm text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23] border border-transparent hover:border-[#262A2E] transition-colors duration-100 cursor-pointer"
        >
          <CustomIcon name="close" size={16} />
        </button>
      </div>
    </div>
  );
}
