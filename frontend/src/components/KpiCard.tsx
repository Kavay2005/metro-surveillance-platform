import React from "react";
import { CustomIcon } from "./CustomIcon";

export interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: string;
  iconColor?: string;
  badge?: string;
  badgeType?: "danger" | "warning" | "success" | "neutral";
  className?: string;
}

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  iconColor = "text-blue-400",
  badge,
  badgeType = "neutral",
  className = "",
}: KpiCardProps) {
  const badgeClasses = {
    danger: "text-red-400 bg-red-500/10 border-red-500/20",
    warning: "text-amber-400 bg-amber-500/10 border-amber-500/20",
    success: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    neutral: "text-slate-400 bg-slate-800/40 border-white/5",
  };

  return (
    <div
      className={`rounded-2xl bg-[#1E293B]/60 border border-white/10 p-5 flex items-center justify-between backdrop-blur-md hover:border-white/20 transition-all duration-300 shadow-lg ${className}`}
    >
      <div className="flex items-center gap-4">
        <div
          className={`w-12 h-12 rounded-xl bg-slate-900/60 border border-white/10 flex items-center justify-center shrink-0 ${iconColor}`}
        >
          <CustomIcon name={icon} size={24} />
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
            {title}
          </p>

          <div className="flex items-baseline gap-2.5 mt-1">
            <span className="text-2xl sm:text-3xl font-bold font-display text-white tracking-tight">
              {value}
            </span>

            {badge && (
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${badgeClasses[badgeType]}`}
              >
                {badge}
              </span>
            )}
          </div>

          {subtitle && (
            <p className="text-xs text-slate-400 mt-0.5 font-sans">
              {subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
