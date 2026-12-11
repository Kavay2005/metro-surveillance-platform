import React from "react";
import { CustomIcon } from "./CustomIcon";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { dismissCriticalAlert, openFallModal } from "../slices/alertSlice";
import { Alert } from "../types/alert";

export interface CriticalAlertBannerProps {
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
    <div className="w-full mb-6 rounded-2xl bg-gradient-to-r from-red-950/80 via-red-900/60 to-red-950/80 border border-red-500/40 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-[0_0_30px_rgba(239,68,68,0.3)] animate-pulse-short backdrop-blur-md">
      <div className="flex items-center gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-red-600/30 border border-red-500/60 flex items-center justify-center shrink-0 text-red-400">
          <CustomIcon name="alert_triangle" size={22} className="animate-bounce" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold px-2 py-0.5 rounded bg-red-600 text-white uppercase tracking-wider">
              {isFall ? "FALL DETECTED" : "CRITICAL ALERT"}
            </span>
            <span className="text-xs text-red-300/80 font-mono">
              {new Date(currentAlert.timestamp).toLocaleTimeString()}
            </span>
          </div>
          <p className="text-sm sm:text-base font-semibold text-white mt-1">
            {currentAlert.message}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
        <button
          onClick={() => dispatch(openFallModal(currentAlert))}
          className="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-semibold transition-all duration-200 cursor-pointer shadow-[0_0_15px_rgba(239,68,68,0.5)] active:scale-95"
        >
          View Incident
        </button>

        <button
          onClick={() => dispatch(dismissCriticalAlert(currentAlert.id))}
          title="Dismiss Banner"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <CustomIcon name="close" size={18} />
        </button>
      </div>
    </div>
  );
}
