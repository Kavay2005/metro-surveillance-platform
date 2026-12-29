import { getDensityBadgeClasses } from "../utils/crowdLevel";

export interface StatusPillProps {
  status: "normal" | "warning" | "critical" | "info" | "resolved" | string;
  /** Optional display text override (defaults to uppercase status) */
  label?: string;
  /** Animates the optional status marker when showDot is true */
  pulse?: boolean;
  /** Optional leading status square indicator (default false) */
  showDot?: boolean;
  /** Optional utility class overrides */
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
  const normalized = status.toLowerCase();

  const dotColor =
    normalized === "critical" || normalized === "high"
      ? "bg-[#B91C1C]"
      : normalized === "warning" || normalized === "medium"
      ? "bg-[#B45309]"
      : normalized === "info"
      ? "bg-[#0F52BA]"
      : normalized === "resolved"
      ? "bg-[#6E7681]"
      : "bg-[#15803D]";

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-sm text-[10px] sm:text-[11px] font-mono tabular-nums font-medium border tracking-wider uppercase ${styles.bg} ${styles.text} ${styles.border} ${className}`}
    >
      {showDot && (
        <span
          className={`w-1.5 h-1.5 rounded-none mr-1.5 shrink-0 ${dotColor} ${
            pulse ? "animate-pulse" : ""
          }`}
        />
      )}
      {displayLabel}
    </span>
  );
}
