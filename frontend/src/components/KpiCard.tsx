import { CustomIcon } from "./CustomIcon";
import { Skeleton } from "./Skeleton";

export interface KpiCardProps {
  title: string;
  value: string | number;
  /** Optional secondary descriptive label */
  subtitle?: string;
  icon: string;
  /** Optional Tailwind color class for the icon */
  iconColor?: string;
  /** Optional short status badge beside the metric value */
  badge?: string;
  /** Semantic tone for the optional badge */
  badgeType?: "danger" | "warning" | "success" | "neutral";
  /** Renders neutral skeleton placeholders matching card geometry */
  loading?: boolean;
  /** Optional utility class overrides */
  className?: string;
}

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  iconColor = "text-[#D94E1F]",
  badge,
  badgeType = "neutral",
  loading = false,
  className = "",
}: KpiCardProps) {
  const badgeClasses: Record<NonNullable<KpiCardProps["badgeType"]>, string> = {
    danger: "text-[#FCA5A5] bg-[#B91C1C]/15 border-[#B91C1C]",
    warning: "text-[#FCD34D] bg-[#B45309]/15 border-[#B45309]",
    success: "text-[#86EFAC] bg-[#15803D]/15 border-[#15803D]",
    neutral: "text-[#9BA1A6] bg-[#1A1E23] border-[#262A2E]",
  };

  if (loading) {
    return (
      <div
        className={`rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-5 flex items-center gap-3.5 min-w-0 ${className}`}
      >
        <Skeleton className="w-10 h-10 shrink-0" />
        <div className="flex-1 min-w-0 space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-24" />
          <Skeleton className="h-3 w-28" />
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-sm bg-[#14171A] border border-[#262A2E] p-4 sm:p-5 flex items-center justify-between min-w-0 ${className}`}
    >
      <div className="flex items-center gap-3 sm:gap-3.5 min-w-0 w-full">
        <div
          className={`w-10 h-10 rounded-sm bg-[#0D0F11] border border-[#262A2E] flex items-center justify-center shrink-0 ${iconColor}`}
        >
          <CustomIcon name={icon} size={20} />
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-mono font-medium text-[#9BA1A6] uppercase tracking-wider truncate">
            {title}
          </p>

          <div className="flex flex-wrap items-baseline gap-2 mt-1">
            <span className="text-xl sm:text-2xl font-semibold font-mono tabular-nums text-[#EDEDEC] tracking-tight">
              {value}
            </span>

            {badge && (
              <span
                className={`text-[10px] font-mono tabular-nums font-medium px-1.5 py-0.5 rounded-sm border uppercase ${badgeClasses[badgeType]}`}
              >
                {badge}
              </span>
            )}
          </div>

          {subtitle && (
            <p className="text-xs text-[#9BA1A6] mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
