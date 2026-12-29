import { useState } from "react";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ChartData,
  ChartOptions,
} from "chart.js";
import { Bar, Line } from "react-chartjs-2";
import { useGetMetricsHistoryQuery, useGetFootfallSummaryQuery } from "../api/metricApi";
import { useGetCamerasQuery } from "../api/cameraApi";
import { useGetTelemetryHistoryQuery } from "../api/streamApi";
import { CustomButton } from "../components/CustomButton";
import { CustomIcon } from "../components/CustomIcon";
import { Skeleton } from "../components/Skeleton";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { setTimeRange } from "../slices/metricsSlice";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

interface TelemetryHistoryItem {
  timestamp: string;
  person_count: number;
  fall_count: number;
  alerts_sent: number;
}

export default function Analytics() {
  const dispatch = useAppDispatch();
  const range = useAppSelector((state) => state.metrics.timeRange);
  const {
    data: summary,
    isLoading: isSummaryLoading,
    isError: isSummaryError,
    refetch: refetchSummary,
  } = useGetFootfallSummaryQuery(undefined);
  const {
    data: metrics = [],
    isLoading: isMetricsLoading,
    isError: isMetricsError,
    refetch: refetchMetrics,
  } = useGetMetricsHistoryQuery({ limit: 60 });
  const {
    data: cameras = [],
    isError: isCamerasError,
    refetch: refetchCameras,
  } = useGetCamerasQuery(undefined);

  const [selectedCameraId, setSelectedCameraId] = useState<number>(1);
  const effectiveCameraId = cameras.some((c) => c.id === selectedCameraId)
    ? selectedCameraId
    : (cameras[0]?.id ?? 1);

  // 5-Second Real-Time Polling Query for detection_histories
  const {
    data: telemetryHistoryRaw = [],
    isLoading: isHistoryLoading,
    isError: isHistoryError,
    refetch: refetchHistory,
  } = useGetTelemetryHistoryQuery(
    { cameraId: effectiveCameraId, limit: 30 },
    { pollingInterval: 5000 }
  );
  const telemetryHistory = telemetryHistoryRaw as TelemetryHistoryItem[];

  const hasApiError = isSummaryError || isMetricsError || isCamerasError || isHistoryError;

  const handleRetryAll = () => {
    if (isSummaryError) refetchSummary();
    if (isMetricsError) refetchMetrics();
    if (isCamerasError) refetchCameras();
    if (isHistoryError) refetchHistory();
  };

  const telemetryLabels = telemetryHistory.map((h) => {
    const d = new Date(h.timestamp);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  });

  const telemetryChartData: ChartData<"line"> = {
    labels: telemetryLabels,
    datasets: [
      {
        label: "Live Person Count",
        data: telemetryHistory.map((h) => h.person_count),
        borderColor: "#0F52BA",
        backgroundColor: "rgba(15, 82, 186, 0.14)",
        fill: true,
        tension: 0.25,
        borderWidth: 2,
        pointRadius: 2,
      },
      {
        label: "Falls Detected",
        data: telemetryHistory.map((h) => h.fall_count),
        borderColor: "#B91C1C",
        backgroundColor: "rgba(185, 28, 28, 0.18)",
        fill: false,
        tension: 0.2,
        borderWidth: 2,
        pointRadius: 3,
      },
      {
        label: "Cumulative Alerts",
        data: telemetryHistory.map((h) => h.alerts_sent),
        borderColor: "#D94E1F",
        backgroundColor: "transparent",
        borderDash: [4, 4],
        fill: false,
        borderWidth: 1.5,
        pointRadius: 0,
      },
    ],
  };

  const telemetryChartOptions: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top",
        labels: {
          color: "#9BA1A6",
          font: { family: "IBM Plex Sans", size: 11 },
          boxWidth: 12,
        },
      },
      tooltip: {
        backgroundColor: "#14171A",
        titleColor: "#EDEDEC",
        bodyColor: "#EDEDEC",
        borderColor: "#262A2E",
        borderWidth: 1,
      },
    },
    scales: {
      x: {
        grid: { color: "rgba(237, 237, 236, 0.05)" },
        ticks: { color: "#9BA1A6", font: { family: "IBM Plex Mono", size: 10 } },
      },
      y: {
        grid: { color: "rgba(237, 237, 236, 0.05)" },
        ticks: { color: "#9BA1A6", font: { family: "IBM Plex Mono", size: 10 }, precision: 0 },
        beginAtZero: true,
      },
    },
  };

  const labels = metrics.map((m) => {
    const d = new Date(m.timestamp);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  });

  const entryExitData: ChartData<"bar"> = {
    labels,
    datasets: [
      {
        label: "Entries (Ingress)",
        data: metrics.map((m) => m.entries),
        backgroundColor: "#0F52BA",
        borderRadius: 2,
      },
      {
        label: "Exits (Egress)",
        data: metrics.map((m) => m.exits),
        backgroundColor: "#15803D",
        borderRadius: 2,
      },
    ],
  };

  const peakHourData: ChartData<"line"> = {
    labels,
    datasets: [
      {
        label: "Zone Occupancy Flow Volume",
        data: metrics.map((m) => m.occupancy),
        borderColor: "#D94E1F",
        backgroundColor: "rgba(217, 78, 31, 0.14)",
        fill: true,
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 0,
      },
    ],
  };

  const barChartOptions: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top",
        labels: {
          color: "#9BA1A6",
          font: { family: "IBM Plex Sans", size: 11 },
        },
      },
      tooltip: {
        backgroundColor: "#14171A",
        titleColor: "#9BA1A6",
        bodyColor: "#EDEDEC",
        borderColor: "#262A2E",
        borderWidth: 1,
      },
    },
    scales: {
      x: {
        grid: { color: "rgba(237, 237, 236, 0.05)" },
        ticks: { color: "#9BA1A6", font: { family: "IBM Plex Mono", size: 10 } },
      },
      y: {
        grid: { color: "rgba(237, 237, 236, 0.05)" },
        ticks: { color: "#9BA1A6", font: { family: "IBM Plex Mono", size: 10 } },
      },
    },
  };

  const lineChartOptions: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top",
        labels: {
          color: "#9BA1A6",
          font: { family: "IBM Plex Sans", size: 11 },
        },
      },
      tooltip: {
        backgroundColor: "#14171A",
        titleColor: "#9BA1A6",
        bodyColor: "#EDEDEC",
        borderColor: "#262A2E",
        borderWidth: 1,
      },
    },
    scales: {
      x: {
        grid: { color: "rgba(237, 237, 236, 0.05)" },
        ticks: { color: "#9BA1A6", font: { family: "IBM Plex Mono", size: 10 } },
      },
      y: {
        grid: { color: "rgba(237, 237, 236, 0.05)" },
        ticks: { color: "#9BA1A6", font: { family: "IBM Plex Mono", size: 10 } },
      },
    },
  };

  const exportCSV = () => {
    const csvContent =
      "data:text/csv;charset=utf-8," +
      ["Timestamp,Occupancy,Entries,Exits,Density"]
        .concat(
          metrics.map(
            (m) =>
              `${m.timestamp},${m.occupancy},${m.entries},${m.exits},${m.density_level}`
          )
        )
        .join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `infernoguard_telemetry_${range}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#262A2E] pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[11px] font-mono tabular-nums text-[#D94E1F] uppercase tracking-wider">
              [04] TELEMETRY ANALYTICS
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-semibold text-[#EDEDEC] tracking-tight">
            Safety Telemetry & Flow Analytics
          </h1>
          <p className="text-xs sm:text-sm text-[#9BA1A6] mt-1">
            Historical occupancy trends, peak density distributions, and line-crossing telemetry
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex rounded-sm bg-[#14171A] border border-[#262A2E] p-1">
            {(["24h", "7d", "30d"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => dispatch(setTimeRange(r))}
                className={`px-3 py-1 rounded-sm text-xs font-mono uppercase transition-colors duration-100 cursor-pointer ${
                  range === r
                    ? "bg-[#D94E1F] text-[#EDEDEC]"
                    : "text-[#9BA1A6] hover:text-[#EDEDEC]"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <CustomButton variant="outline" size="sm" icon="download" onClick={exportCSV}>
            Export CSV
          </CustomButton>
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
                Analytics telemetry query error
              </p>
              <p className="text-xs font-mono text-[#9BA1A6] mt-0.5">
                Unable to load one or more historical metric series.
              </p>
            </div>
          </div>
          <CustomButton variant="outline" size="sm" icon="refresh" onClick={handleRetryAll}>
            Retry
          </CustomButton>
        </div>
      )}

      {/* KPI Highlight Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {isSummaryLoading ? (
          <>
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </>
        ) : (
          <>
            <div className="p-4 sm:p-5 rounded-sm bg-[#14171A] border border-[#262A2E] min-w-0">
              <span className="text-[11px] font-mono font-medium text-[#9BA1A6] uppercase tracking-wider">
                Today&apos;s Total Entries
              </span>
              <p className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-[#93C5FD] mt-1">
                {summary?.total_entries_today?.toLocaleString() ?? "0"}
              </p>
              <span className="text-xs text-[#6E7681] font-mono">Aggregated zone entries</span>
            </div>

            <div className="p-4 sm:p-5 rounded-sm bg-[#14171A] border border-[#262A2E] min-w-0">
              <span className="text-[11px] font-mono font-medium text-[#9BA1A6] uppercase tracking-wider">
                Today&apos;s Total Exits
              </span>
              <p className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-[#86EFAC] mt-1">
                {summary?.total_exits_today?.toLocaleString() ?? "0"}
              </p>
              <span className="text-xs text-[#6E7681] font-mono tabular-nums">
                Net Flow:{" "}
                {summary?.net_flow != null
                  ? `${summary.net_flow >= 0 ? "+" : ""}${summary.net_flow.toLocaleString()}`
                  : "0"}{" "}
                Personnel
              </span>
            </div>

            <div className="p-4 sm:p-5 rounded-sm bg-[#14171A] border border-[#262A2E] min-w-0">
              <span className="text-[11px] font-mono font-medium text-[#9BA1A6] uppercase tracking-wider">
                System Uptime
              </span>
              <p className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-[#EDEDEC] mt-1">
                {summary?.system_uptime != null ? `${summary.system_uptime}%` : "100%"}
              </p>
              <span className="text-xs text-[#86EFAC] font-mono">Nominal telemetry status</span>
            </div>
          </>
        )}
      </div>

      {/* Historical Telemetry Trends (5-Second Polling Ledger) */}
      <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-[#262A2E] pb-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC]">
              Historical Telemetry Trends (5-Second Polling Ledger)
            </h3>
            <p className="text-xs text-[#9BA1A6] mt-0.5">
              Persistent time-series log from <code>detection_histories</code>. Remains intact even after stream closure.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 min-w-0 w-full sm:w-auto">
            {cameras.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 min-w-0 w-full sm:w-auto">
                <span className="text-xs text-[#9BA1A6] font-mono">Camera:</span>
                <select
                  value={effectiveCameraId}
                  onChange={(e) => setSelectedCameraId(Number(e.target.value))}
                  aria-label="Select camera for telemetry history"
                  className="w-full sm:w-auto max-w-full min-w-0 px-2.5 py-1 rounded-sm bg-[#0D0F11] border border-[#262A2E] text-[#EDEDEC] text-xs font-mono tabular-nums focus:outline-none focus:border-[#D94E1F]"
                >
                  {cameras.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (ID: #{c.id})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <span className="text-xs font-mono tabular-nums text-[#9BA1A6] bg-[#0D0F11] px-2.5 py-1 rounded-sm border border-[#262A2E] max-w-full min-w-0">
              {telemetryHistory.length} snapshots recorded
            </span>
          </div>
        </div>

        <div className="w-full h-64 sm:h-72">
          {isHistoryLoading ? (
            <Skeleton className="w-full h-full" label="Loading telemetry trend ledger" />
          ) : telemetryHistory.length === 0 ? (
            <div className="h-full flex items-center justify-center text-[#6E7681] font-mono text-xs">
              Waiting for stream telemetry to populate history...
            </div>
          ) : (
            <Line data={telemetryChartData} options={telemetryChartOptions} />
          )}
        </div>
      </div>

      {/* Two Column Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Entry vs Exit Bar Chart */}
        <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 flex flex-col justify-between min-w-0">
          <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC] mb-4">
            Entries vs Exits by Time Period
          </h3>
          <div className="w-full h-72">
            {isMetricsLoading ? (
              <Skeleton className="w-full h-full" label="Loading entry and exit comparison chart" />
            ) : (
              <Bar data={entryExitData} options={barChartOptions} />
            )}
          </div>
        </div>

        {/* Peak-Hour Occupancy Surge Volume */}
        <div className="rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 flex flex-col justify-between min-w-0">
          <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC] mb-4">
            Peak-Hour Occupancy Surge Volume
          </h3>
          <div className="w-full h-72">
            {isMetricsLoading ? (
              <Skeleton className="w-full h-full" label="Loading occupancy surge volume chart" />
            ) : (
              <Line data={peakHourData} options={lineChartOptions} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
