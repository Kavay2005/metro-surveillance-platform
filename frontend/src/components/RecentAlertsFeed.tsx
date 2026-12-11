import React from "react";
import { Link } from "react-router-dom";
import { CustomIcon } from "./CustomIcon";
import { Alert } from "../types/alert";
import { formatTimeAgo } from "../utils/formatters";
import { useAppDispatch } from "../hooks/storeHooks";
import { openFallModal } from "../slices/alertSlice";

export interface RecentAlertsFeedProps {
  alerts?: Alert[];
  className?: string;
}

export function RecentAlertsFeed({
  alerts = [],
  className = "",
}: RecentAlertsFeedProps) {
  const dispatch = useAppDispatch();

  const displayAlerts: Alert[] = alerts.slice(0, 6);

  const getAlertIcon = (severity: string) => {
    switch (severity.toLowerCase()) {
      case "critical":
        return { name: "alert_triangle", color: "text-red-400" };
      case "warning":
        return { name: "alert_triangle", color: "text-amber-400" };
      case "resolved":
      case "info":
      default:
        return { name: "info", color: "text-blue-400" };
    }
  };

  const getSeverityTitleColor = (severity: string) => {
    switch (severity.toLowerCase()) {
      case "critical":
        return "text-red-400";
      case "warning":
        return "text-amber-400";
      case "resolved":
        return "text-sky-400";
      default:
        return "text-blue-400";
    }
  };

  return (
    <div
      className={`rounded-2xl bg-[#1E293B]/60 border border-white/10 p-5 sm:p-6 backdrop-blur-md flex flex-col justify-between shadow-xl ${className}`}
    >
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base sm:text-lg font-bold text-white tracking-tight font-display">
          Recent Alerts
        </h3>
        <Link
          to="/alerts"
          className="text-xs font-semibold text-blue-400 hover:text-blue-300 transition-colors"
        >
          View All
        </Link>
      </div>

      <div className="flex flex-col divide-y divide-white/5 overflow-y-auto max-h-[360px] pr-1">
        {displayAlerts.length === 0 ? (
          <div className="py-8 text-center text-slate-400">
            <CustomIcon name="shield" size={32} className="text-emerald-400/40 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-300">No active alerts</p>
            <p className="text-xs text-slate-500 mt-0.5">All station zones operating normally</p>
          </div>
        ) : (
          displayAlerts.map((item) => {
          const icon = getAlertIcon(item.severity);
          const titleColor = getSeverityTitleColor(item.severity);
          const isFall = item.alert_type === "FALL_DETECTED";

          return (
            <div
              key={item.id}
              onClick={() => {
                if (isFall) dispatch(openFallModal(item));
              }}
              className={`py-3.5 flex items-start justify-between gap-3 group transition-colors rounded-xl px-2 -mx-2 hover:bg-white/5 ${
                isFall ? "cursor-pointer" : ""
              }`}
            >
              <div className="flex items-start gap-3">
                <div className={`mt-0.5 shrink-0 ${icon.color}`}>
                  <CustomIcon name={icon.name} size={18} />
                </div>

                <div>
                  <h4 className={`text-sm font-semibold tracking-tight ${titleColor}`}>
                    {item.message}
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5 font-sans">
                    {item.camera_id || (item.zone_id ? `Zone ${item.zone_id}` : "Station Wide")}
                  </p>
                </div>
              </div>

              <span className="text-xs font-mono text-slate-500 shrink-0 whitespace-nowrap">
                {formatTimeAgo(item.timestamp)}
              </span>
            </div>
          );
        })
      )}
      </div>
    </div>
  );
}
