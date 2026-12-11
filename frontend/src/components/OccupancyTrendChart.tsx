import React, { useState } from "react";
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
  metrics?: Metric[];
  className?: string;
}

import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { setSelectedChartMetric } from "../slices/metricsSlice";

export function OccupancyTrendChart({
  metrics = [],
  className = "",
}: OccupancyTrendChartProps) {
  const dispatch = useAppDispatch();
  const activeTab = useAppSelector((state) => state.metrics.selectedChartMetric);

  const tabs = [
    { id: "alertsOverTime", label: "Alerts Over Time" },
  ];

  // Derive timestamps and values dynamically from live metrics
  const labels: string[] = metrics.map((m) => {
    const d = new Date(m.timestamp);
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  });

  const datasetValues: number[] = metrics.map((m) => m.occupancy);

  const chartData: ChartData<"line"> = {
    labels: labels.slice(-datasetValues.length),
    datasets: [
      {
        label: "Alerts Over Time",
        data: datasetValues,
        fill: true,
        borderColor: "#3B82F6",
        borderWidth: 2.5,
        backgroundColor: (context) => {
          const ctx = context.chart.ctx;
          const gradient = ctx.createLinearGradient(0, 0, 0, 300);
          gradient.addColorStop(0, "rgba(59, 130, 246, 0.45)");
          gradient.addColorStop(0.5, "rgba(59, 130, 246, 0.15)");
          gradient.addColorStop(1, "rgba(59, 130, 246, 0.0)");
          return gradient;
        },
        tension: 0.45,
        pointRadius: 0,
        pointHoverRadius: 6,
        pointHoverBackgroundColor: "#60A5FA",
        pointHoverBorderColor: "#FFFFFF",
        pointHoverBorderWidth: 2,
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
        backgroundColor: "rgba(15, 23, 42, 0.9)",
        titleColor: "#94A3B8",
        bodyColor: "#FFFFFF",
        borderColor: "rgba(255, 255, 255, 0.15)",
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
          color: "rgba(255, 255, 255, 0.04)",
        },
        ticks: {
          color: "#64748B",
          font: {
            size: 11,
          },
          maxTicksLimit: 8,
        },
      },
      y: {
        grid: {
          display: true,
          color: "rgba(255, 255, 255, 0.04)",
        },
        ticks: {
          color: "#64748B",
          font: {
            size: 11,
          },
        },
        beginAtZero: true,
      },
    },
  };

  return (
    <div
      className={`rounded-2xl bg-[#1E293B]/60 border border-white/10 p-5 sm:p-6 backdrop-blur-md flex flex-col justify-between shadow-xl ${className}`}
    >
      <div>
        <h3 className="text-base sm:text-lg font-bold text-white tracking-tight font-display mb-4">
          Alerts Over Time
        </h3>

        {/* Filter Pills matching mockup */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => dispatch(setSelectedChartMetric(tab.id as any))}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 cursor-pointer select-none ${
                  isActive
                    ? "bg-blue-600 text-white shadow-[0_0_15px_rgba(59,130,246,0.4)]"
                    : "bg-slate-800/60 text-slate-400 hover:text-white hover:bg-slate-700/60 border border-white/5"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="w-full h-[260px] sm:h-[300px] flex items-center justify-center">
        {metrics.length === 0 ? (
          <div className="text-center text-slate-500 text-sm">
            Waiting for live telemetry stream...
          </div>
        ) : (
          <Line data={chartData} options={chartOptions} />
        )}
      </div>
    </div>
  );
}
