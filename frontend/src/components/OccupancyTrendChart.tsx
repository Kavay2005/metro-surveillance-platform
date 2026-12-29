import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  ChartOptions,
  ChartData,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { Metric } from "../types/metric";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { setSelectedChartMetric } from "../slices/metricsSlice";
import { Skeleton } from "./Skeleton";

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export interface OccupancyTrendChartProps {
  /** Time-series metric snapshots to plot */
  metrics?: Metric[];
  /** Renders neutral skeleton placeholders while loading */
  loading?: boolean;
  /** Optional utility class overrides */
  className?: string;
}

export function OccupancyTrendChart({
  metrics = [],
  loading = false,
  className = "",
}: OccupancyTrendChartProps) {
  const dispatch = useAppDispatch();
  const activeTab = useAppSelector((state) => state.metrics.selectedChartMetric);

  const tabs: Array<{ id: "alertsOverTime"; label: string }> = [
    { id: "alertsOverTime", label: "Alerts Over Time" },
  ];

  const labels: string[] = metrics.map((m) => {
    const d = new Date(m.timestamp);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  });

  const datasetValues: number[] = metrics.map((m) => m.occupancy);

  const chartData: ChartData<"line"> = {
    labels: labels.slice(-datasetValues.length),
    datasets: [
      {
        label: "Telemetry Occupancy",
        data: datasetValues,
        fill: true,
        borderColor: "#D94E1F",
        borderWidth: 2,
        backgroundColor: "rgba(217, 78, 31, 0.14)",
        tension: 0.25,
        pointRadius: 0,
        pointHoverRadius: 5,
        pointHoverBackgroundColor: "#D94E1F",
        pointHoverBorderColor: "#EDEDEC",
        pointHoverBorderWidth: 1.5,
      },
    ],
  };

  const chartOptions: ChartOptions<"line"> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: "index",
      intersect: false,
    },
    plugins: {
      legend: {
        display: false,
      },
      tooltip: {
        backgroundColor: "#14171A",
        titleColor: "#9BA1A6",
        bodyColor: "#EDEDEC",
        borderColor: "#262A2E",
        borderWidth: 1,
        padding: 10,
        boxPadding: 4,
        displayColors: false,
      },
    },
    scales: {
      x: {
        grid: {
          display: true,
          color: "rgba(237, 237, 236, 0.05)",
        },
        ticks: {
          color: "#9BA1A6",
          font: {
            family: "IBM Plex Mono",
            size: 11,
          },
          maxTicksLimit: 8,
        },
      },
      y: {
        grid: {
          display: true,
          color: "rgba(237, 237, 236, 0.05)",
        },
        ticks: {
          color: "#9BA1A6",
          font: {
            family: "IBM Plex Mono",
            size: 11,
          },
        },
        beginAtZero: true,
      },
    },
  };

  return (
    <div
      className={`rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-6 flex flex-col justify-between min-w-0 ${className}`}
    >
      <div>
        <h3 className="text-sm sm:text-base font-semibold text-[#EDEDEC] tracking-tight mb-3">
          Alerts Over Time
        </h3>

        <div className="flex flex-wrap items-center gap-2 mb-5">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => dispatch(setSelectedChartMetric(tab.id))}
                className={`px-3 py-1 rounded-sm border text-xs font-mono transition-colors duration-100 cursor-pointer select-none ${
                  isActive
                    ? "bg-[#D94E1F] text-[#EDEDEC] border-[#D94E1F]"
                    : "bg-[#0D0F11] text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23] border-[#262A2E]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="w-full h-[240px] sm:h-[280px] flex items-center justify-center">
        {loading ? (
          <Skeleton className="w-full h-full" label="Loading occupancy trend chart" />
        ) : metrics.length === 0 ? (
          <div className="text-center text-[#6E7681] font-mono text-xs">
            Waiting for live telemetry stream...
          </div>
        ) : (
          <Line data={chartData} options={chartOptions} />
        )}
      </div>
    </div>
  );
}
