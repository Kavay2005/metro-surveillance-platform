import React, { useState } from "react";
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

export default function Analytics() {
  const dispatch = useAppDispatch();
  const range = useAppSelector((state) => state.metrics.timeRange);
  const { data: summary } = useGetFootfallSummaryQuery(undefined);
  const { data: metrics = [] } = useGetMetricsHistoryQuery({ limit: 60 });
  const { data: cameras = [] } = useGetCamerasQuery(undefined);

  const [selectedCameraId, setSelectedCameraId] = useState<number>(1);

  React.useEffect(() => {
    if (cameras.length > 0 && !cameras.some((c: any) => c.id === selectedCameraId)) {
      setSelectedCameraId(cameras[0].id);
    }
  }, [cameras, selectedCameraId]);

  // 5-Second Real-Time Polling Query for detection_histories
  const { data: telemetryHistory = [] } = useGetTelemetryHistoryQuery(
    { cameraId: selectedCameraId, limit: 30 },
    { pollingInterval: 5000 }
  );

  const telemetryLabels = telemetryHistory.map((h: any) => {
    const d = new Date(h.timestamp);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  });

  const telemetryChartData: ChartData<"line"> = {
    labels: telemetryLabels,
    datasets: [
      {
        label: "Live Person Count",
        data: telemetryHistory.map((h: any) => h.person_count),
        borderColor: "#0F52BA", // Technical Cobalt
        backgroundColor: "rgba(15, 82, 186, 0.15)",
        fill: true,
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 2,
      },
      {
        label: "Falls Detected",
        data: telemetryHistory.map((h: any) => h.fall_count),
        borderColor: "#B91C1C", // Critical Red
        backgroundColor: "rgba(185, 28, 28, 0.2)",
        fill: false,
        tension: 0.2,
        borderWidth: 2.5,
        pointRadius: 3,
      },
      {
        label: "Cumulative Alerts",
        data: telemetryHistory.map((h: any) => h.alerts_sent),
        borderColor: "#D94E1F", // Oxide Orange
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
        backgroundColor: "rgba(20, 23, 26, 0.95)",
        titleColor: "#EDEDEC",
        bodyColor: "#EDEDEC",
        borderColor: "#262A2E",
        borderWidth: 1,
      },
    },
    scales: {
      x: {
        grid: { color: "rgba(255, 255, 255, 0.05)" },
        ticks: { color: "#9BA1A6", font: { family: "IBM Plex Mono", size: 10 } },
      },
      y: {
        grid: { color: "rgba(255, 255, 255, 0.05)" },
        ticks: { color: "#9BA1A6", font: { family: "IBM Plex Mono", size: 10 }, precision: 0 },
        beginAtZero: true,
      },
    },
  };

  const labels = metrics.map((m) => {
    const d = new Date(m.timestamp);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  });

  // Grouped Entry vs Exit Bar Chart Data derived from API metrics
  const entryExitData: ChartData<"bar"> = {
    labels: labels,
    datasets: [
      {
        label: "Entries (Boarding)",
        data: metrics.map((m) => m.entries),
        backgroundColor: "rgba(59, 130, 246, 0.8)",
        borderRadius: 6,
      },
      {
        label: "Exits (Alighting)",
        data: metrics.map((m) => m.exits),
        backgroundColor: "rgba(16, 185, 129, 0.8)",
        borderRadius: 6,
      },
    ],
  };

  const peakHourData: ChartData<"line"> = {
    labels: labels,
    datasets: [
      {
        label: "Commuter Flow Volume",
        data: metrics.map((m) => m.occupancy),
        borderColor: "#F59E0B",
        backgroundColor: "rgba(245, 158, 11, 0.2)",
        fill: true,
        tension: 0.4,
      },
    ],
  };

  const chartOptions: ChartOptions<any> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top",
        labels: {
          color: "#94A3B8",
          font: { size: 12 },
        },
      },
      tooltip: {
        backgroundColor: "rgba(15, 23, 42, 0.9)",
        titleColor: "#94A3B8",
        bodyColor: "#FFFFFF",
      },
    },
    scales: {
      x: {
        grid: { color: "rgba(255, 255, 255, 0.04)" },
        ticks: { color: "#64748B" },
      },
      y: {
        grid: { color: "rgba(255, 255, 255, 0.04)" },
        ticks: { color: "#64748B" },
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
    link.setAttribute("download", `metro_station_analytics_${range}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
            Commuter Analytics & Trends
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Historical footfall analysis, peak commuting distributions, and line-crossing metrics
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex rounded-xl bg-slate-900 border border-white/10 p-1">
            {(["24h", "7d", "30d"] as const).map((r) => (
              <button
                key={r}
                onClick={() => dispatch(setTimeRange(r))}
                className={`px-3 py-1 rounded-lg text-xs font-semibold uppercase transition-all cursor-pointer ${
                  range === r ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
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

      {/* KPI Highlight Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-2xl bg-[#1E293B]/60 border border-white/10 backdrop-blur-md">
          <span className="text-xs font-semibold text-slate-400 uppercase">Today's Total Entries</span>
          <p className="text-2xl sm:text-3xl font-bold text-blue-400 mt-1">
            {summary?.total_entries_today?.toLocaleString() ?? "0"}
          </p>
          <span className="text-xs text-slate-500 font-mono">Aggregated passenger arrivals</span>
        </div>

        <div className="p-5 rounded-2xl bg-[#1E293B]/60 border border-white/10 backdrop-blur-md">
          <span className="text-xs font-semibold text-slate-400 uppercase">Today's Total Exits</span>
          <p className="text-2xl sm:text-3xl font-bold text-emerald-400 mt-1">
            {summary?.total_exits_today?.toLocaleString() ?? "0"}
          </p>
          <span className="text-xs text-slate-500 font-mono">
            Net Flow: {summary?.net_flow != null ? `${summary.net_flow >= 0 ? "+" : ""}${summary.net_flow.toLocaleString()}` : "0"} Commuters
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-[#1E293B]/60 border border-white/10 backdrop-blur-md">
          <span className="text-xs font-semibold text-slate-400 uppercase">System Uptime</span>
          <p className="text-2xl sm:text-3xl font-bold text-white mt-1">
            {summary?.system_uptime != null ? `${summary.system_uptime}%` : "100%"}
          </p>
          <span className="text-xs text-emerald-400 font-mono">Nominal telemetry status</span>
        </div>
      </div>

      {/* Historical Telemetry Trends (5-Second Polling Ledger) */}
      <div className="rounded-2xl bg-[#14171A] border border-[#262A2E] p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4 border-b border-white/10 pb-3">
          <div>
            <h3 className="text-base font-bold text-white font-display">
              Historical Telemetry Trends (5-Second Polling Ledger)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Persistent time-series log from <code>detection_histories</code>. Remains intact even after stream closure.
            </p>
          </div>
          <div className="flex items-center gap-3">
            {cameras.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-mono">Camera:</span>
                <select
                  value={selectedCameraId}
                  onChange={(e) => setSelectedCameraId(Number(e.target.value))}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 border border-white/10 text-white text-xs font-mono focus:border-blue-500"
                >
                  {cameras.map((c: any) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (ID: #{c.id})
                    </option>
                  ))}
                </select>
              </div>
            )}
            <span className="text-xs font-mono text-slate-400 bg-slate-900/80 px-2.5 py-1 rounded-lg border border-white/5">
              {telemetryHistory.length} snapshots recorded
            </span>
          </div>
        </div>

        <div className="w-full h-64 sm:h-72">
          {telemetryHistory.length === 0 ? (
            <div className="h-full flex items-center justify-center text-slate-500 text-sm">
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
        <div className="rounded-2xl bg-[#1E293B]/60 border border-white/10 p-5 sm:p-6 backdrop-blur-md shadow-xl flex flex-col justify-between">
          <h3 className="text-base font-bold text-white mb-4">Entries vs Exits by Time Period</h3>
          <div className="w-full h-72">
            <Bar data={entryExitData} options={chartOptions} />
          </div>
        </div>

        {/* Peak-Hour Occupancy Volume */}
        <div className="rounded-2xl bg-[#1E293B]/60 border border-white/10 p-5 sm:p-6 backdrop-blur-md shadow-xl flex flex-col justify-between">
          <h3 className="text-base font-bold text-white mb-4">Peak-Hour Commuter Surge Volume</h3>
          <div className="w-full h-72">
            <Line data={peakHourData} options={chartOptions} />
          </div>
        </div>
      </div>
    </div>
  );
}
