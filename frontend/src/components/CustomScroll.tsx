import React, { useState, useEffect } from "react";

export interface CustomScrollProps {
  colorTheme?: "blue" | "red" | "emerald" | "amber";
  height?: number;
  className?: string;
}

export function CustomScroll({
  colorTheme = "blue",
  height = 3,
  className = "",
}: CustomScrollProps) {
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      const totalHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const progress = (window.scrollY / totalHeight) * 100;
        setScrollProgress(progress);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener("scroll", handleScroll);
    };
  }, []);

  const themeGradients = {
    blue: "from-blue-600 via-cyan-500 to-indigo-600",
    red: "from-red-600 via-amber-500 to-red-500",
    emerald: "from-emerald-500 via-teal-500 to-emerald-600",
    amber: "from-amber-500 via-orange-500 to-red-500",
  };

  const gradient = themeGradients[colorTheme] || themeGradients.blue;

  return (
    <div
      className={`fixed top-0 left-0 right-0 z-50 w-full pointer-events-none ${className}`}
      style={{ height: `${height}px` }}
    >
      <div
        className={`h-full bg-gradient-to-r ${gradient} transition-all duration-75 ease-out shadow-[0_2px_10px_rgba(59,130,246,0.4)]`}
        style={{ width: `${scrollProgress}%` }}
      />
    </div>
  );
}
