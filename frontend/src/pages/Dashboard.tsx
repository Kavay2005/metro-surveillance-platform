import React from "react";
import { CriticalAlertBanner } from "../components/CriticalAlertBanner";
import { KpiCard } from "../components/KpiCard";
import { OccupancyTrendChart } from "../components/OccupancyTrendChart";
import { RecentAlertsFeed } from "../components/RecentAlertsFeed";
import { StatusPill } from "../components/StatusPill";
import { useGetFootfallSummaryQuery, useGetMetricsHistoryQuery } from "../api/metricApi";
import { useGetAlertsQuery } from "../api/alertApi";
import { useGetZonesQuery } from "../api/zoneApi";
import { formatTimeAgo } from "../utils/formatters";

export default function Dashboard() {
  const { data: summary } = useGetFootfallSummaryQuery(undefined);
  const { data: metrics } = useGetMetricsHistoryQuery({ limit: 40 });
  const { data: alerts } = useGetAlertsQuery({ limit: 10 });
  const { data: zones } = useGetZonesQuery(undefined);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
            Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Real-time monitoring and safety status
          </p>
        </div>
      </div>

      {/* Critical Alert Banner matching mockup */}
      <CriticalAlertBanner />

      {/* 4 Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Cameras"
          value={summary?.total_cameras_count ?? 0}
          subtitle="Monitored"
          icon="grid"
          iconColor="text-blue-400"
        />

        <KpiCard
          title="Active Alerts"
          value={summary?.active_alerts_count ?? 0}
          subtitle="In Progress"
          badge={summary?.active_alerts_count ? `${summary.active_alerts_count} active` : undefined}
          badgeType={summary?.active_alerts_count ? "danger" : "neutral"}
          icon="alert_triangle"
          iconColor="text-red-400"
        />

        <KpiCard
          title="System Uptime"
          value={summary?.system_uptime != null ? `${summary.system_uptime}%` : "100%"}
          subtitle="Last 30 days"
          icon="clock"
          iconColor="text-blue-400"
        />

        <KpiCard
          title="Last Incident"
          value={summary?.last_incident_time ? formatTimeAgo(summary.last_incident_time) : "None"}
          subtitle={summary?.last_incident_time ? "Reported" : "Nominal"}
          icon="alert_circle"
          iconColor="text-amber-400"
        />
      </div>

      {/* Main Content Grid matching mockup */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Alerts Over Time Glowing Chart */}
        <div className="lg:col-span-2 space-y-6">
          <OccupancyTrendChart metrics={metrics} />

          {/* Live Zone Status Cards */}
          <div className="rounded-2xl bg-[#1E293B]/60 border border-white/10 p-5 sm:p-6 backdrop-blur-md shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base sm:text-lg font-bold text-white tracking-tight font-display">
                Monitored Platform Zones
              </h3>
              <span className="text-xs text-slate-400">Live Occupancy & Capacity</span>
            </div>

            {(!zones || zones.length === 0) ? (
              <div className="p-8 text-center text-slate-500 text-xs">
                Connecting to platform telemetry stream...
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {zones.map((zone) => {
                  const ratio = Math.round((zone.current_occupancy / zone.capacity) * 100);
                  return (
                    <div
                      key={zone.id}
                      className="p-3.5 rounded-xl bg-slate-900/60 border border-white/5 hover:border-white/15 transition-all flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-white">{zone.name}</span>
                        <StatusPill status={zone.density_level} pulse={zone.density_level === "critical"} />
                      </div>

                      <div className="mt-3">
                        <div className="flex justify-between text-xs text-slate-400 mb-1">
                          <span>Commuters: {zone.current_occupancy} / {zone.capacity}</span>
                          <span className="font-mono">{ratio}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              zone.density_level === "critical"
                                ? "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]"
                                : zone.density_level === "warning"
                                ? "bg-amber-400"
                                : "bg-emerald-400"
                            }`}
                            style={{ width: `${Math.min(100, ratio)}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Recent Alerts Feed matching mockup */}
        <div className="lg:col-span-1">
          <RecentAlertsFeed alerts={alerts} />
        </div>
      </div>
    </div>
  );
}
