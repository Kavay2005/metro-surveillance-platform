import { useState } from "react";
import {
  useGetAlertsQuery,
  useAcknowledgeAlertMutation,
  useMarkFalseAlarmMutation,
} from "../api/alertApi";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { Skeleton } from "../components/Skeleton";
import { StatusPill } from "../components/StatusPill";
import { useAppDispatch } from "../hooks/storeHooks";
import { openFallModal } from "../slices/alertSlice";
import { Alert } from "../types/alert";
import { formatTimeAgo, formatTimestamp } from "../utils/formatters";

export default function Alerts() {
  const dispatch = useAppDispatch();
  const [filterSeverity, setFilterSeverity] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const { data: alerts = [], isLoading, isError, refetch } = useGetAlertsQuery(undefined);
  const [acknowledgeAlert] = useAcknowledgeAlertMutation();
  const [markFalseAlarm] = useMarkFalseAlarmMutation();

  const filteredAlerts = alerts.filter((alert) => {
    if (filterSeverity !== "all" && alert.severity.toLowerCase() !== filterSeverity.toLowerCase()) {
      return false;
    }
    if (filterStatus !== "all" && alert.status.toLowerCase() !== filterStatus.toLowerCase()) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#262A2E] pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-mono tabular-nums text-[#D94E1F] uppercase tracking-wider">
              [03] INCIDENT LEDGER
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold text-[#EDEDEC] tracking-tight">
            Incident & Alert Console
          </h1>
          <p className="text-xs sm:text-sm text-[#9BA1A6] mt-1">
            Real-time emergency detection and historical incident audit ledger
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <CustomButton
            variant="outline"
            size="sm"
            icon="refresh"
            onClick={() => refetch()}
          >
            Refresh
          </CustomButton>
        </div>
      </div>

      {/* API Error Banner */}
      {isError && (
        <div
          role="alert"
          className="rounded-sm bg-[#14171A] border border-[#B91C1C] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <CustomIcon name="alert_triangle" size={18} className="text-[#FCA5A5] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-medium text-[#EDEDEC]">
                Failed to retrieve alert ledger
              </p>
              <p className="text-xs font-mono text-[#9BA1A6] mt-0.5">
                The alerts telemetry endpoint returned an error.
              </p>
            </div>
          </div>
          <CustomButton variant="outline" size="sm" icon="refresh" onClick={() => refetch()}>
            Retry
          </CustomButton>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="text-xs font-mono text-[#9BA1A6] mr-1">Severity:</span>
          {["all", "critical", "warning", "resolved", "info"].map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setFilterSeverity(sev)}
              className={`px-2.5 py-1 rounded-sm text-xs font-mono capitalize transition-colors duration-100 cursor-pointer border ${
                filterSeverity === sev
                  ? "bg-[#D94E1F] text-[#EDEDEC] border-[#D94E1F]"
                  : "bg-[#0D0F11] text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23] border-[#262A2E]"
              }`}
            >
              {sev}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="text-xs font-mono text-[#9BA1A6] mr-1">Status:</span>
          {["all", "new", "acknowledged", "false_alarm", "closed"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`px-2.5 py-1 rounded-sm text-xs font-mono capitalize transition-colors duration-100 cursor-pointer border ${
                filterStatus === st
                  ? "bg-[#1A1E23] text-[#EDEDEC] border-[#6E7681]"
                  : "bg-[#0D0F11] text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23] border-[#262A2E]"
              }`}
            >
              {st.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Alerts Table */}
      <div className="rounded-sm bg-[#14171A] border border-[#262A2E] overflow-hidden">
        {isLoading ? (
          <div className="p-4 sm:p-6 space-y-3" role="status" aria-label="Loading incident alerts">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="py-3 border-b border-[#262A2E] last:border-b-0 grid grid-cols-1 sm:grid-cols-6 gap-3 items-center"
              >
                <Skeleton className="h-5 w-20" />
                <div className="sm:col-span-2 space-y-1.5">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-6 w-20 sm:justify-self-end" />
              </div>
            ))}
          </div>
        ) : filteredAlerts.length === 0 ? (
          <div className="p-10 sm:p-12 text-center text-[#9BA1A6]">
            <CustomIcon name="shield" size={36} className="text-[#15803D] mx-auto mb-3" />
            <p className="text-sm sm:text-base font-semibold text-[#EDEDEC]">
              No alerts match the selected criteria
            </p>
            <p className="text-xs font-mono text-[#6E7681] mt-1">
              All monitored facility zones nominal.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#262A2E] bg-[#0D0F11] text-[11px] font-mono font-semibold uppercase tracking-wider text-[#9BA1A6]">
                  <th className="py-3 px-4">Severity</th>
                  <th className="py-3 px-4">Alert Details</th>
                  <th className="py-3 px-4">Camera / Zone</th>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#262A2E] text-xs sm:text-sm">
                {filteredAlerts.map((alert: Alert) => {
                  const isFall = alert.alert_type === "FALL_DETECTED";
                  return (
                    <tr
                      key={alert.id}
                      className="hover:bg-[#1A1E23] transition-colors duration-100"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusPill status={alert.severity} pulse={alert.severity === "critical"} />
                      </td>

                      <td className="py-3.5 px-4 min-w-[200px]">
                        <div className="font-medium text-[#EDEDEC]">
                          {alert.message}
                        </div>
                        <div className="text-[11px] text-[#9BA1A6] font-mono tabular-nums mt-0.5">
                          Type: {alert.alert_type} : Confidence: {(alert.confidence * 100).toFixed(0)}%
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-mono tabular-nums text-[#EDEDEC]">
                          {alert.camera_id || (alert.zone_id ? `Zone ${alert.zone_id}` : "All Zones")}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums">
                        <div className="text-[#EDEDEC] text-xs">{formatTimeAgo(alert.timestamp)}</div>
                        <div className="text-[11px] text-[#6E7681]">
                          {formatTimestamp(alert.timestamp)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap capitalize">
                        <span
                          className={`px-2 py-0.5 rounded-sm text-[11px] font-mono font-medium border ${
                            alert.status === "new"
                              ? "bg-[#B91C1C]/15 text-[#FCA5A5] border-[#B91C1C]"
                              : alert.status === "acknowledged"
                              ? "bg-[#0F52BA]/15 text-[#93C5FD] border-[#0F52BA]"
                              : alert.status === "false_alarm"
                              ? "bg-[#1A1E23] text-[#9BA1A6] border-[#262A2E]"
                              : "bg-[#15803D]/15 text-[#86EFAC] border-[#15803D]"
                          }`}
                        >
                          {alert.status.replace("_", " ")}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-right space-x-2">
                        {isFall && (
                          <CustomButton
                            size="sm"
                            variant="primary"
                            onClick={() => dispatch(openFallModal(alert))}
                          >
                            Inspect
                          </CustomButton>
                        )}

                        {alert.status === "new" && (
                          <>
                            <CustomButton
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                acknowledgeAlert({
                                  alertId: alert.id,
                                  operatorName: "Console Operator",
                                })
                              }
                            >
                              Ack
                            </CustomButton>
                            <CustomButton
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                markFalseAlarm({
                                  alertId: alert.id,
                                  operatorName: "Console Operator",
                                })
                              }
                            >
                              False
                            </CustomButton>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
