export function getDensityLevel(occupancy: number, capacity: number): "normal" | "warning" | "critical" {
  if (capacity <= 0) return "normal";
  const ratio = occupancy / capacity;
  if (ratio >= 0.90) return "critical";
  if (ratio >= 0.70) return "warning";
  return "normal";
}

export function getDensityBadgeClasses(level: string): { bg: string; text: string; border: string; glow: string } {
  switch (level.toLowerCase()) {
    case "critical":
      return {
        bg: "bg-red-500/20",
        text: "text-red-400",
        border: "border-red-500/50",
        glow: "shadow-[0_0_15px_rgba(239,68,68,0.4)]"
      };
    case "warning":
      return {
        bg: "bg-amber-500/20",
        text: "text-amber-400",
        border: "border-amber-500/50",
        glow: "shadow-[0_0_15px_rgba(245,158,11,0.3)]"
      };
    case "info":
      return {
        bg: "bg-blue-500/20",
        text: "text-blue-400",
        border: "border-blue-500/50",
        glow: "shadow-[0_0_15px_rgba(59,130,246,0.3)]"
      };
    case "resolved":
      return {
        bg: "bg-sky-500/20",
        text: "text-sky-400",
        border: "border-sky-500/50",
        glow: "shadow-[0_0_15px_rgba(56,189,248,0.3)]"
      };
    default:
      return {
        bg: "bg-emerald-500/20",
        text: "text-emerald-400",
        border: "border-emerald-500/50",
        glow: "shadow-[0_0_15px_rgba(16,185,129,0.3)]"
      };
  }
}
