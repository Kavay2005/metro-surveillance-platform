import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CustomIcon } from "./CustomIcon";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { toggleSound } from "../slices/alertSlice";
import { logout } from "../slices/authSlice";

export interface NavbarProps {
  className?: string;
}

export function Navbar({ className = "" }: NavbarProps) {
  const location = useLocation();
  const dispatch = useAppDispatch();

  const wsConnected = useAppSelector((state) => state.ui.wsConnected);
  const soundEnabled = useAppSelector((state) => state.alert.soundEnabled);
  const user = useAppSelector((state) => state.auth.user);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);

  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);

  const navItems = [
    { path: "/", label: "Home", icon: "home" },
    { path: "/alerts", label: "Alerts", icon: "alert_triangle" },
    { path: "/zones", label: "Live Feed", icon: "video" },
    { path: "/analytics", label: "Analytics", icon: "activity" },
    { path: "/settings", label: "Settings", icon: "settings" },
  ];

  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name || ""}`.trim()
    : user?.username || "Operator";

  return (
    <header
      className={`sticky top-0 z-40 w-full bg-[#0B0F17]/90 backdrop-blur-md border-b border-white/10 px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between ${className}`}
    >
      {/* Brand Identity */}
      <Link to="/" className="flex items-center gap-3 group">
        <div className="w-9 h-9 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center p-1.5 group-hover:scale-105 transition-transform shadow-[0_0_15px_rgba(59,130,246,0.3)]">
          <img src="/metro_safety_icon.svg" alt="Metro Safety" className="w-full h-full object-contain" />
        </div>
        <span className="text-lg sm:text-xl font-bold font-display text-white tracking-tight">
          Metro <span className="text-blue-400">Safety</span>
        </span>
      </Link>

      {/* Center Navigation Pills - shown when authenticated */}
      {isAuthenticated && (
        <nav className="hidden md:flex items-center gap-1.5 p-1 rounded-2xl bg-slate-900/60 border border-white/5">
          {navItems.map((item) => {
            const isActive =
              location.pathname === item.path ||
              (item.path !== "/" && location.pathname.startsWith(item.path));
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 ${
                  isActive
                    ? "bg-blue-600 text-white shadow-[0_0_15px_rgba(59,130,246,0.4)]"
                    : "text-slate-400 hover:text-white hover:bg-white/5"
                }`}
              >
                <CustomIcon name={item.icon} size={16} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      )}

      {/* Right Controls: WS status, Audio Mute, and Admin Profile */}
      <div className="flex items-center gap-3">
        {/* WebSocket Connection Status Pill */}
        <div
          title={wsConnected ? "Connected to Live Telemetry" : "Connecting to Station Stream..."}
          className={`flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
            wsConnected
              ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
              : "bg-red-500/10 text-red-400 border-red-500/30 animate-pulse"
          }`}
        >
          <span className="hidden sm:inline">
            {wsConnected ? "Live" : "Reconnecting"}
          </span>
        </div>

        {/* Audio Siren Toggle */}
        <button
          onClick={() => dispatch(toggleSound())}
          title={soundEnabled ? "Mute Station Alarms" : "Unmute Station Alarms"}
          className={`p-2 rounded-xl border transition-colors cursor-pointer ${
            soundEnabled
              ? "bg-slate-900/60 border-white/10 text-slate-300 hover:text-white hover:bg-white/10"
              : "bg-red-950/40 border-red-500/40 text-red-400"
          }`}
        >
          <CustomIcon name={soundEnabled ? "volume_2" : "volume_x"} size={17} />
        </button>

        {/* Admin Profile Dropdown or Sign In */}
        {isAuthenticated ? (
          <div className="relative">
            <button
              onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
              className="flex items-center gap-2 p-1.5 sm:px-3 sm:py-1.5 rounded-full bg-blue-600/20 border border-blue-500/30 text-white text-xs sm:text-sm font-semibold hover:bg-blue-600/30 transition-all cursor-pointer"
            >
              <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-white text-xs font-bold uppercase">
                {displayName.charAt(0)}
              </div>
              <span className="hidden sm:inline">{displayName}</span>
              <CustomIcon name="chevron_down" size={14} className="text-slate-400" />
            </button>

            {profileDropdownOpen && (
              <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-[#0F172A] border border-white/15 shadow-2xl p-2 z-50 animate-fade-in">
                <div className="px-3 py-2 border-b border-white/10">
                  <p className="text-xs font-bold text-white truncate">{displayName}</p>
                  <p className="text-[10px] text-slate-400 font-mono truncate">{user?.email || "admin@metrosafety.internal"}</p>
                  <span className="inline-block mt-1 text-[9px] px-1.5 py-0.5 rounded bg-blue-600/30 text-blue-300 border border-blue-500/30 font-semibold uppercase">
                    {user?.role || "OPERATOR"}
                  </span>
                </div>
                <Link
                  to="/settings"
                  onClick={() => setProfileDropdownOpen(false)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-300 hover:text-white hover:bg-white/5 rounded-xl transition-colors mt-1"
                >
                  <CustomIcon name="settings" size={14} />
                  <span>Station Config</span>
                </Link>
                <button
                  onClick={() => {
                    setProfileDropdownOpen(false);
                    dispatch(logout());
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-red-400 hover:bg-red-500/10 rounded-xl transition-colors cursor-pointer text-left"
                >
                  <CustomIcon name="close" size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <Link
            to="/login"
            className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold transition-all shadow-[0_0_15px_rgba(59,130,246,0.3)]"
          >
            <CustomIcon name="user" size={14} />
            <span>Sign In</span>
          </Link>
        )}
      </div>
    </header>
  );
}
