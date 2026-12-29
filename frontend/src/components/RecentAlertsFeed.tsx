import { Link } from "react-router-dom";
import { CustomIcon } from "./CustomIcon";
import { Skeleton } from "./Skeleton";
import { Alert } from "../types/alert";
import { formatTimeAgo } from "../utils/formatters";
import { useAppDispatch } from "../hooks/storeHooks";
import { openFallModal } from "../slices/alertSlice";

export interface RecentAlertsFeedProps {
  /** Recent alert events ordered newest first */
  alerts?: Alert[];
  /** Renders neutral skeleton rows while alert feed is loading */
  loading?: boolean;
  /** Optional utility class overrides */
  className?: string;
}

export function RecentAlertsFeed({
  alerts = [],
  loading = false,
  className = "",
}: RecentAlertsFeedProps) {
  const dispatch = useAppDispatch();

  const displayAlerts: Alert[] = alerts.slice(0, 6);

  const getAlertIcon = (severity: string) => {
    switch (severity.toLowerCase()) {
      case "critical":
        return { name: "alert_triangle", color: "text-[#FCA5A5]" };
      case "warning":
        return { name: "alert_triangle", color: "text-[#FCD34D]" };
      case "resolved":
        return { name: "info", color: "text-[#9BA1A6]" };
      case "info":
      default:
        return { name: "info", color: "text-[#93C5FD]" };
    }
  };

  const getSeverityTitleColor = (severity: string) => {
    switch (severity.toLowerCase()) {
      case "critical":
        return "text-[#FCA5A5]";
      case "warning":
        return "text-[#FCD34D]";
      case "resolved":
        return "text-[#9BA1A6]";
      default:
        return "text-[#EDEDEC]";
    }
  };

  return (
    <div
      className={`rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 flex flex-col justify-between min-w-0 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-[#262A2E]">
        <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC] tracking-tight">
          Recent Alerts
        </h3>
        <Link
          to="/alerts"
          className="text-xs font-mono text-[#D94E1F] hover:text-[#EDEDEC] transition-colors duration-100 shrink-0"
        >
          View All
        </Link>
      </div>

      <div className="flex flex-col divide-y divide-[#262A2E] overflow-y-auto max-h-[360px]">
        {loading ? (
          <div className="space-y-3 py-1" role="status" aria-label="Loading recent alerts">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="py-2 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                  <Skeleton className="w-4 h-4 mt-0.5 shrink-0" />
                  <div className="flex-1 space-y-1.5 min-w-0">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-3 w-1/2" />
                  </div>
                </div>
                <Skeleton className="h-3 w-14 shrink-0" />
              </div>
            ))}
          </div>
        ) : displayAlerts.length === 0 ? (
          <div className="py-8 text-center text-[#9BA1A6]">
            <CustomIcon name="shield" size={28} className="text-[#15803D] mx-auto mb-2" />
            <p className="text-sm font-medium text-[#EDEDEC]">No active alerts</p>
            <p className="text-xs text-[#6E7681] mt-0.5">
              All facility zones operating normally
            </p>
          </div>
        ) : (
          displayAlerts.map((item) => {
            const icon = getAlertIcon(item.severity);
            const titleColor = getSeverityTitleColor(item.severity);
            const isFall = item.alert_type === "FALL_DETECTED";
            const locationLabel =
              item.camera_id || (item.zone_id ? `Zone ${item.zone_id}` : "Facility Wide");

            return (
              <div
                key={item.id}
                role={isFall ? "button" : undefined}
                tabIndex={isFall ? 0 : undefined}
                onClick={() => {
                  if (isFall) dispatch(openFallModal(item));
                }}
                onKeyDown={(e) => {
                  if (isFall && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    dispatch(openFallModal(item));
                  }
                }}
                className={`py-3 px-2 rounded-sm flex items-start justify-between gap-2.5 min-w-0 ${
                  isFall
                    ? "cursor-pointer hover:bg-[#1A1E23] transition-colors duration-100"
                    : ""
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className={`mt-0.5 shrink-0 ${icon.color}`}>
                    <CustomIcon name={icon.name} size={16} />
                  </div>

                  <div className="min-w-0">
                    <h4 className={`text-xs sm:text-sm font-medium tracking-tight break-words ${titleColor}`}>
                      {item.message}
                    </h4>
                    <p className="text-[11px] font-mono tabular-nums text-[#9BA1A6] mt-0.5 truncate">
                      {locationLabel}
                    </p>
                  </div>
                </div>

                <span className="text-[11px] font-mono tabular-nums text-[#6E7681] shrink-0 whitespace-nowrap">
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
