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
    case "high":
      return {
        bg: "bg-[#B91C1C]/15",
        text: "text-[#FCA5A5]",
        border: "border-[#B91C1C]",
        glow: "",
      };
    case "warning":
    case "medium":
      return {
        bg: "bg-[#B45309]/15",
        text: "text-[#FCD34D]",
        border: "border-[#B45309]",
        glow: "",
      };
    case "info":
      return {
        bg: "bg-[#0F52BA]/15",
        text: "text-[#93C5FD]",
        border: "border-[#0F52BA]",
        glow: "",
      };
    case "resolved":
      return {
        bg: "bg-[#1A1E23]",
        text: "text-[#9BA1A6]",
        border: "border-[#262A2E]",
        glow: "",
      };
    default:
      return {
        bg: "bg-[#15803D]/15",
        text: "text-[#86EFAC]",
        border: "border-[#15803D]",
        glow: "",
      };
  }
}
