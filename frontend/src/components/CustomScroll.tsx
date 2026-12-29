import { useState, useEffect } from "react";

export interface CustomScrollProps {
  /** Progress bar color token (default "oxide") */
  colorTheme?: "oxide" | "blue" | "red" | "emerald" | "amber";
  /** Bar thickness in pixels (default 2) */
  height?: number;
  /** Additional container classes */
  className?: string;
}

export function CustomScroll({
  colorTheme = "oxide",
  height = 2,
  className = "",
}: CustomScrollProps) {
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const progress = Math.min(100, Math.max(0, (window.scrollY / totalHeight) * 100));
        setScrollProgress(progress);
      } else {
        setScrollProgress(0);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const themeColors: Record<NonNullable<CustomScrollProps["colorTheme"]>, string> = {
    oxide: "bg-[#D94E1F]",
    blue: "bg-[#0F52BA]",
    red: "bg-[#B91C1C]",
    emerald: "bg-[#15803D]",
    amber: "bg-[#B45309]",
  };

  const barColor = themeColors[colorTheme] || themeColors.oxide;

  return (
    <div
      aria-hidden="true"
      className={`fixed top-0 left-0 right-0 z-50 w-full pointer-events-none ${className}`}
      style={{ height: `${height}px` }}
    >
      <div
        className={`h-full ${barColor} transition-[width] duration-75 ease-out`}
        style={{ width: `${scrollProgress}%` }}
      />
    </div>
  );
}
