import React, { useState } from "react";
import { useGetAlertsQuery, useAcknowledgeAlertMutation, useMarkFalseAlarmMutation } from "../api/alertApi";
import { StatusPill } from "../components/StatusPill";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { useAppDispatch } from "../hooks/storeHooks";
import { openFallModal } from "../slices/alertSlice";
import { formatTimeAgo, formatTimestamp } from "../utils/formatters";
import { Alert } from "../types/alert";

export default function Alerts() {
  const dispatch = useAppDispatch();
  const [filterSeverity, setFilterSeverity] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const { data: alerts = [], isLoading, refetch } = useGetAlertsQuery(undefined);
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
            Station Alert Console
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Real-time emergency detection and historical incident audit log
          </p>
        </div>

        <div className="flex items-center gap-3">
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

      {/* Filter Toolbar */}
      <div className="rounded-2xl bg-[#1E293B]/60 border border-white/10 p-4 backdrop-blur-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 font-semibold mr-1">Severity:</span>
          {["all", "critical", "warning", "resolved", "info"].map((sev) => (
            <button
              key={sev}
              onClick={() => setFilterSeverity(sev)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer ${
                filterSeverity === sev
                  ? "bg-blue-600 text-white shadow-[0_0_12px_rgba(59,130,246,0.4)]"
                  : "bg-slate-900/60 text-slate-400 hover:text-white border border-white/5"
              }`}
            >
              {sev}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 font-semibold mr-1">Status:</span>
          {["all", "new", "acknowledged", "false_alarm", "closed"].map((st) => (
            <button
              key={st}
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize transition-all cursor-pointer ${
                filterStatus === st
                  ? "bg-slate-700 text-white border border-white/20"
                  : "bg-slate-900/40 text-slate-400 hover:text-white border border-white/5"
              }`}
            >
              {st.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Alerts Table / Feed */}
      <div className="rounded-2xl bg-[#1E293B]/60 border border-white/10 overflow-hidden backdrop-blur-md shadow-xl">
        {isLoading ? (
          <div className="p-12 text-center text-slate-400">Loading station alerts...</div>
        ) : filteredAlerts.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <CustomIcon name="shield" size={40} className="text-emerald-400/40 mx-auto mb-3" />
            <p className="text-base font-semibold text-white">No alerts match the selected criteria</p>
            <p className="text-xs text-slate-500 mt-1">Station safety status is nominal.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-slate-900/50 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="py-3.5 px-4">Severity</th>
                  <th className="py-3.5 px-4">Alert Details</th>
                  <th className="py-3.5 px-4">Camera / Zone</th>
                  <th className="py-3.5 px-4">Timestamp</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs sm:text-sm">
                {filteredAlerts.map((alert: Alert) => {
                  const isFall = alert.alert_type === "FALL_DETECTED";
                  return (
                    <tr
                      key={alert.id}
                      className="hover:bg-white/5 transition-colors group"
                    >
                      <td className="py-4 px-4 whitespace-nowrap">
                        <StatusPill status={alert.severity} pulse={alert.severity === "critical"} />
                      </td>

                      <td className="py-4 px-4">
                        <div className="font-semibold text-white group-hover:text-blue-300 transition-colors">
                          {alert.message}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                          Type: {alert.alert_type} • Confidence: {(alert.confidence * 100).toFixed(0)}%
                        </div>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="font-mono text-slate-300">
                          {alert.camera_id || (alert.zone_id ? `Zone ${alert.zone_id}` : "All Station")}
                        </span>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        <div className="text-slate-300">{formatTimeAgo(alert.timestamp)}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{formatTimestamp(alert.timestamp)}</div>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap capitalize">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            alert.status === "new"
                              ? "bg-red-500/20 text-red-400 border border-red-500/30"
                              : alert.status === "acknowledged"
                              ? "bg-blue-500/20 text-blue-400 border border-blue-500/30"
                              : alert.status === "false_alarm"
                              ? "bg-slate-700 text-slate-300"
                              : "bg-emerald-500/20 text-emerald-400"
                          }`}
                        >
                          {alert.status.replace("_", " ")}
                        </span>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap text-right space-x-2">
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
                              onClick={() => acknowledgeAlert({ alertId: alert.id, operatorName: "Console Operator" })}
                            >
                              Ack
                            </CustomButton>
                            <CustomButton
                              size="sm"
                              variant="ghost"
                              onClick={() => markFalseAlarm({ alertId: alert.id, operatorName: "Console Operator" })}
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
