import React from "react";
import { CustomIcon } from "./CustomIcon";
import { STATION_NAME } from "../utils/constants";

export interface FooterProps {
  className?: string;
}

export function Footer({ className = "" }: FooterProps) {
  return (
    <footer
      className={`w-full border-t border-white/5 bg-[#0B0F17]/80 backdrop-blur-sm py-4 px-4 sm:px-6 lg:px-8 mt-12 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 ${className}`}
    >
      <div className="flex items-center gap-2">
        <img src="/metro_safety_icon.svg" alt="Metro Safety" className="w-4 h-4 object-contain inline-block" />
        <span>{STATION_NAME}</span>
        <span>•</span>
        <span className="font-mono text-emerald-400/80">AI Safety System v2.4</span>
      </div>

      <div className="flex items-center gap-4 text-[11px]">
        <span>Status: <strong className="text-emerald-400">Nominal</strong></span>
        <span>•</span>
        <span>Telemetry Stream: <strong className="text-blue-400 font-mono">25.0 FPS</strong></span>
        <span>•</span>
        <span>Local Station Network</span>
      </div>
    </footer>
  );
}
