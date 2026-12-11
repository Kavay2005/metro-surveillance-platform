import React from "react";
import { Navbar } from "../components/Navbar";
import { CustomScroll } from "../components/CustomScroll";
import { FallAlertModal } from "../components/FallAlertModal";
import { useWebSocket } from "../hooks/useWebSocket";

export interface MainLayoutProps {
  children: React.ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  // Activate real-time telemetry and WebSocket event dispatcher across the platform
  useWebSocket();

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col relative selection:bg-blue-600 selection:text-white">
      {/* Lenis / scroll indicator */}
      <CustomScroll colorTheme="blue" height={3} />

      {/* 5 Vertical Background Dotted Grid Lines matching InfernoGuard AI specification */}
      <div className="fixed inset-0 pointer-events-none z-0 flex justify-between max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="vertical-grid-line" />
        <div className="vertical-grid-line hidden sm:block" />
        <div className="vertical-grid-line hidden md:block" />
        <div className="vertical-grid-line hidden lg:block" />
        <div className="vertical-grid-line" />
      </div>

      {/* Persistent Topbar */}
      <Navbar />

      {/* Main Page Content */}
      <main className="relative z-10 flex-grow w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {children}
      </main>

      {/* Persistent Emergency Fall Alert Modal */}
      <FallAlertModal />
    </div>
  );
}
