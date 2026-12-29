import React from "react";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { CustomScroll } from "../components/CustomScroll";
import { FallAlertModal } from "../components/FallAlertModal";
import { useWebSocket } from "../hooks/useWebSocket";

export interface MainLayoutProps {
  /** Route content rendered inside the main console frame */
  children: React.ReactNode;
}

export function MainLayout({ children }: MainLayoutProps) {
  useWebSocket();

  return (
    <div className="min-h-screen bg-[#0D0F11] text-[#EDEDEC] flex flex-col relative selection:bg-[#D94E1F] selection:text-[#EDEDEC] min-w-0">
      <CustomScroll colorTheme="oxide" height={2} />

      {/* 5 Vertical Background Dotted Grid Lines spanning main container bounds */}
      <div className="fixed inset-0 pointer-events-none z-0 flex justify-between max-w-7xl mx-auto px-2 min-[320px]:px-4 sm:px-6 lg:px-8">
        <div className="vertical-grid-line" />
        <div className="vertical-grid-line hidden sm:block" />
        <div className="vertical-grid-line hidden md:block" />
        <div className="vertical-grid-line hidden lg:block" />
        <div className="vertical-grid-line" />
      </div>

      <Navbar />

      <main className="relative z-10 flex-grow w-full max-w-7xl mx-auto px-2 min-[320px]:px-4 sm:px-6 lg:px-8 py-4 sm:py-8 min-w-0">
        {children}
      </main>

      <div className="relative z-10">
        <Footer />
      </div>

      <FallAlertModal />
    </div>
  );
}
