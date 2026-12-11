import React from "react";
import { getDensityBadgeClasses } from "../utils/crowdLevel";

export interface StatusPillProps {
  status: "normal" | "warning" | "critical" | "info" | "resolved" | string;
  label?: string;
  pulse?: boolean;
  /** Optional leading dot indicator (default false) */
  showDot?: boolean;
  className?: string;
}

export function StatusPill({
  status,
  label,
  pulse = false,
  showDot = false,
  className = "",
}: StatusPillProps) {
  const styles = getDensityBadgeClasses(status);
  const displayLabel = label || status.toUpperCase();

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border tracking-wider uppercase transition-all duration-300 ${styles.bg} ${styles.text} ${styles.border} ${styles.glow} ${className}`}
    >
      {showDot && (
        <span
          className={`w-1.5 h-1.5 rounded-full mr-1.5 shrink-0 ${
            status === "critical"
              ? "bg-red-500"
              : status === "warning"
              ? "bg-amber-400"
              : status === "info"
              ? "bg-blue-400"
              : status === "resolved"
              ? "bg-sky-400"
              : "bg-emerald-400"
          } ${pulse ? "animate-pulse" : ""}`}
        />
      )}
      {displayLabel}
    </span>
  );
}
