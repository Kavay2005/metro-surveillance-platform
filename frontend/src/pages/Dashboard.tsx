import { CriticalAlertBanner } from "../components/CriticalAlertBanner";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { KpiCard } from "../components/KpiCard";
import { OccupancyTrendChart } from "../components/OccupancyTrendChart";
import { RecentAlertsFeed } from "../components/RecentAlertsFeed";
import { Skeleton } from "../components/Skeleton";
import { StatusPill } from "../components/StatusPill";
import { useGetFootfallSummaryQuery, useGetMetricsHistoryQuery } from "../api/metricApi";
import { useGetAlertsQuery } from "../api/alertApi";
import { useGetZonesQuery } from "../api/zoneApi";
import { formatTimeAgo } from "../utils/formatters";

export default function Dashboard() {
  const {
    data: summary,
    isLoading: isSummaryLoading,
    isError: isSummaryError,
    refetch: refetchSummary,
  } = useGetFootfallSummaryQuery(undefined);
  const {
    data: metrics,
    isLoading: isMetricsLoading,
    isError: isMetricsError,
    refetch: refetchMetrics,
  } = useGetMetricsHistoryQuery({ limit: 40 });
  const {
    data: alerts,
    isLoading: isAlertsLoading,
    isError: isAlertsError,
    refetch: refetchAlerts,
  } = useGetAlertsQuery({ limit: 10 });
  const {
    data: zones,
    isLoading: isZonesLoading,
    isError: isZonesError,
    refetch: refetchZones,
  } = useGetZonesQuery(undefined);

  const hasApiError = isSummaryError || isMetricsError || isAlertsError || isZonesError;

  const handleRetryAll = () => {
    if (isSummaryError) refetchSummary();
    if (isMetricsError) refetchMetrics();
    if (isAlertsError) refetchAlerts();
    if (isZonesError) refetchZones();
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#262A2E] pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-mono tabular-nums text-[#D94E1F] uppercase tracking-wider">
              [01] OPERATIONS OVERVIEW
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold text-[#EDEDEC] tracking-tight">
            Operations Console
          </h1>
          <p className="text-xs sm:text-sm text-[#9BA1A6] mt-1">
            Real-time optical vision telemetry and facility safety status
          </p>
        </div>
      </div>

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
                Telemetry synchronization error
              </p>
              <p className="text-xs font-mono text-[#9BA1A6] mt-0.5">
                One or more live facility endpoints failed to respond.
              </p>
            </div>
          </div>
          <CustomButton
            variant="outline"
            size="sm"
            icon="refresh"
            onClick={handleRetryAll}
            className="shrink-0"
          >
            Retry Sync
          </CustomButton>
        </div>
      )}

      {/* Critical Alert Banner */}
      <CriticalAlertBanner />

      {/* 4 Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Cameras"
          value={summary?.total_cameras_count ?? 0}
          subtitle="Monitored"
          icon="grid"
          iconColor="text-[#0F52BA]"
          loading={isSummaryLoading}
        />

        <KpiCard
          title="Active Alerts"
          value={summary?.active_alerts_count ?? 0}
          subtitle="In Progress"
          badge={summary?.active_alerts_count ? `${summary.active_alerts_count} active` : undefined}
          badgeType={summary?.active_alerts_count ? "danger" : "neutral"}
          icon="alert_triangle"
          iconColor="text-[#FCA5A5]"
          loading={isSummaryLoading}
        />

        <KpiCard
          title="System Uptime"
          value={summary?.system_uptime != null ? `${summary.system_uptime}%` : "100%"}
          subtitle="Last 30 days"
          icon="clock"
          iconColor="text-[#86EFAC]"
          loading={isSummaryLoading}
        />

        <KpiCard
          title="Last Incident"
          value={summary?.last_incident_time ? formatTimeAgo(summary.last_incident_time) : "None"}
          subtitle={summary?.last_incident_time ? "Reported" : "Nominal"}
          icon="alert_circle"
          iconColor="text-[#D94E1F]"
          loading={isSummaryLoading}
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Alerts Over Time Chart + Monitored Safety Zones */}
        <div className="lg:col-span-2 space-y-6 min-w-0">
          <OccupancyTrendChart metrics={metrics} loading={isMetricsLoading} />

          {/* Live Zone Status Matrix */}
          <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-[#262A2E]">
              <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC] tracking-tight">
                Monitored Safety Zones
              </h3>
              <span className="text-xs font-mono text-[#9BA1A6]">
                Live Occupancy & Capacity
              </span>
            </div>

            {isZonesLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="status" aria-label="Loading monitored safety zones">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-sm bg-[#0D0F11] border border-[#262A2E] space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-4 w-16" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <Skeleton className="h-3 w-24" />
                        <Skeleton className="h-3 w-8" />
                      </div>
                      <Skeleton className="h-1.5 w-full" radius="none" />
                    </div>
                  </div>
                ))}
              </div>
            ) : !zones || zones.length === 0 ? (
              <div className="p-8 text-center text-[#6E7681] font-mono text-xs">
                Awaiting zone telemetry stream...
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {zones.map((zone) => {
                  const ratio =
                    zone.capacity > 0
                      ? Math.round((zone.current_occupancy / zone.capacity) * 100)
                      : 0;
                  return (
                    <div
                      key={zone.id}
                      className="p-3.5 rounded-sm bg-[#0D0F11] border border-[#262A2E] hover:border-[#6E7681] transition-colors duration-100 flex flex-col justify-between min-w-0"
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <span className="text-sm font-medium text-[#EDEDEC] truncate">
                          {zone.name}
                        </span>
                        <StatusPill
                          status={zone.density_level}
                          pulse={zone.density_level === "critical"}
                        />
                      </div>

                      <div className="mt-3">
                        <div className="flex flex-wrap justify-between gap-1 text-xs font-mono tabular-nums text-[#9BA1A6] mb-1.5">
                          <span>
                            Occupancy: {zone.current_occupancy} / {zone.capacity}
                          </span>
                          <span className="text-[#EDEDEC]">{ratio}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-none bg-[#1A1E23] overflow-hidden">
                          <div
                            className={`h-full transition-colors duration-100 ${
                              zone.density_level === "critical"
                                ? "bg-[#B91C1C]"
                                : zone.density_level === "warning"
                                ? "bg-[#B45309]"
                                : "bg-[#15803D]"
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

        {/* Right Column: Recent Alerts Feed */}
        <div className="lg:col-span-1 min-w-0">
          <RecentAlertsFeed alerts={alerts} loading={isAlertsLoading} />
        </div>
      </div>
    </div>
  );
}
