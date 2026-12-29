import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import logoImg from "../assets/infernoguard-logo.webp";
import { CustomIcon } from "./CustomIcon";
import { useAppDispatch, useAppSelector } from "../hooks/storeHooks";
import { toggleSound } from "../slices/alertSlice";
import { logout } from "../slices/authSlice";

export interface NavbarProps {
  /** Optional className for layout overrides */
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const protectedNavItems = [
    { path: "/", label: "Home", icon: "home" },
    { path: "/alerts", label: "Alerts", icon: "alert_triangle" },
    { path: "/zones", label: "Live Feed", icon: "video" },
    { path: "/analytics", label: "Analytics", icon: "activity" },
    { path: "/settings", label: "Settings", icon: "settings" },
  ];

  const publicNavItems = [
    { path: "/terms", label: "Terms", icon: "shield" },
    { path: "/privacy", label: "Privacy", icon: "lock" },
  ];

  const navItems = isAuthenticated ? protectedNavItems : publicNavItems;

  const displayName = user?.first_name
    ? `${user.first_name} ${user.last_name || ""}`.trim()
    : user?.username || "Operator";

  const statusLabel = !isAuthenticated
    ? "[STANDBY]"
    : wsConnected
    ? "[LIVE]"
    : "[RECONNECTING]";

  const statusTitle = !isAuthenticated
    ? "Sign in required for live telemetry stream"
    : wsConnected
    ? "Connected to Live Telemetry"
    : "Connecting to Vision Telemetry...";

  const statusClasses = !isAuthenticated
    ? "bg-[#14171A] text-[#9BA1A6] border-[#262A2E]"
    : wsConnected
    ? "bg-[#15803D]/15 text-[#86EFAC] border-[#15803D]"
    : "bg-[#B45309]/15 text-[#FCD34D] border-[#B45309]";

  const isPathActive = (path: string) =>
    location.pathname === path ||
    (path !== "/" && location.pathname.startsWith(path));

  return (
    <header
      className={`sticky top-0 z-40 w-full bg-[#0D0F11] border-b border-[#262A2E] ${className}`}
    >
      <div className="max-w-7xl mx-auto px-2 min-[320px]:px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 min-w-0">
        {/* Brand Identity */}
        <Link
          to={isAuthenticated ? "/" : "/login"}
          onClick={() => setMobileMenuOpen(false)}
          className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink"
        >
          <div className="w-7 h-7 sm:w-8 sm:h-8 bg-[#F7F6F2] border border-[#262A2E] p-1 rounded-sm shrink-0 flex items-center justify-center">
            <img
              src={logoImg}
              alt="InfernoGuard AI"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0 flex items-baseline gap-1">
            <span className="text-[11px] min-[240px]:text-xs sm:text-sm md:text-base font-semibold tracking-tight text-[#EDEDEC] truncate">
              InfernoGuard
            </span>
            <span className="text-[11px] min-[240px]:text-xs sm:text-sm md:text-base font-mono font-semibold text-[#D94E1F] shrink-0">
              AI
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-1 bg-[#14171A] border border-[#262A2E] p-1 rounded-sm"
        >
          {navItems.map((item) => {
            const active = isPathActive(item.path);
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-medium transition-colors duration-100 ${
                  active
                    ? "bg-[#D94E1F] text-[#EDEDEC]"
                    : "text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23]"
                }`}
              >
                <CustomIcon name={item.icon} size={14} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right Telemetry & Session Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Status Pill */}
          <span
            title={statusTitle}
            className={`hidden min-[320px]:inline-flex items-center px-2 py-1 rounded-sm border font-mono tabular-nums text-[10px] sm:text-[11px] font-medium tracking-tight ${statusClasses}`}
          >
            {statusLabel}
          </span>

          {/* Audio Siren Toggle (Authenticated Operators Only) */}
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => dispatch(toggleSound())}
              title={soundEnabled ? "Mute Safety Alarms" : "Unmute Safety Alarms"}
              aria-label={soundEnabled ? "Mute Safety Alarms" : "Unmute Safety Alarms"}
              className={`hidden sm:inline-flex items-center justify-center p-1.5 rounded-sm border transition-colors duration-100 cursor-pointer ${
                soundEnabled
                  ? "bg-[#14171A] border-[#262A2E] text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23]"
                  : "bg-[#B91C1C]/15 border-[#B91C1C] text-[#FCA5A5]"
              }`}
            >
              <CustomIcon name={soundEnabled ? "volume_2" : "volume_x"} size={15} />
            </button>
          )}

          {/* Authenticated Operator Menu or Public Sign In */}
          {isAuthenticated ? (
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setProfileDropdownOpen((prev) => !prev)}
                aria-expanded={profileDropdownOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 px-2.5 py-1 rounded-sm bg-[#14171A] border border-[#262A2E] text-[#EDEDEC] text-xs font-medium hover:bg-[#1A1E23] transition-colors duration-100 cursor-pointer"
              >
                <span className="w-5 h-5 rounded-sm bg-[#D94E1F] text-[#EDEDEC] flex items-center justify-center font-mono text-[11px] font-semibold uppercase shrink-0">
                  {displayName.charAt(0)}
                </span>
                <span className="hidden lg:inline max-w-[120px] truncate">
                  {displayName}
                </span>
                <CustomIcon name="chevron_down" size={13} className="text-[#9BA1A6]" />
              </button>

              {profileDropdownOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-56 rounded-sm bg-[#14171A] border border-[#262A2E] p-1.5 z-50"
                >
                  <div className="px-2.5 py-2 border-b border-[#262A2E]">
                    <p className="text-xs font-semibold text-[#EDEDEC] truncate">
                      {displayName}
                    </p>
                    <p className="text-[11px] text-[#9BA1A6] font-mono truncate">
                      {user?.email || "operator@infernoguard.local"}
                    </p>
                    <span className="inline-block mt-1.5 text-[10px] px-1.5 py-0.5 rounded-sm bg-[#1A1E23] text-[#EDEDEC] border border-[#262A2E] font-mono uppercase">
                      {user?.role || "OPERATOR"}
                    </span>
                  </div>
                  <Link
                    to="/settings"
                    role="menuitem"
                    onClick={() => setProfileDropdownOpen(false)}
                    className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23] rounded-sm transition-colors duration-100 mt-1"
                  >
                    <CustomIcon name="settings" size={14} />
                    <span>Facility Config</span>
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      dispatch(logout());
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-[#FCA5A5] hover:bg-[#B91C1C]/15 rounded-sm transition-colors duration-100 cursor-pointer text-left"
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
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-[#D94E1F] hover:bg-[#B83E14] text-[#EDEDEC] text-xs font-medium transition-colors duration-100"
            >
              <CustomIcon name="user" size={13} />
              <span>Sign In</span>
            </Link>
          )}

          {/* Responsive Mobile / Smartwatch Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="md:hidden inline-flex items-center justify-center p-1.5 rounded-sm bg-[#14171A] border border-[#262A2E] text-[#EDEDEC] hover:bg-[#1A1E23] transition-colors duration-100 cursor-pointer"
          >
            <CustomIcon name={mobileMenuOpen ? "close" : "grid"} size={15} />
          </button>
        </div>
      </div>

      {/* Collapsible Mobile & Smartwatch Drawer (<768px) */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#262A2E] bg-[#14171A] px-2 min-[320px]:px-4 py-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#262A2E]">
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-sm border font-mono tabular-nums text-[10px] font-medium ${statusClasses}`}
            >
              {statusLabel}
            </span>
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => dispatch(toggleSound())}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border text-[11px] font-mono transition-colors duration-100 cursor-pointer ${
                  soundEnabled
                    ? "bg-[#0D0F11] border-[#262A2E] text-[#9BA1A6] hover:text-[#EDEDEC]"
                    : "bg-[#B91C1C]/15 border-[#B91C1C] text-[#FCA5A5]"
                }`}
              >
                <CustomIcon name={soundEnabled ? "volume_2" : "volume_x"} size={13} />
                <span>{soundEnabled ? "Audio On" : "Muted"}</span>
              </button>
            )}
          </div>

          <nav aria-label="Mobile Navigation" className="grid grid-cols-1 gap-1">
            {navItems.map((item) => {
              const active = isPathActive(item.path);
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-2 px-2.5 py-2 rounded-sm text-xs font-medium transition-colors duration-100 ${
                    active
                      ? "bg-[#D94E1F] text-[#EDEDEC]"
                      : "text-[#9BA1A6] hover:text-[#EDEDEC] hover:bg-[#1A1E23]"
                  }`}
                >
                  <CustomIcon name={item.icon} size={14} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="pt-2 border-t border-[#262A2E]">
            {isAuthenticated ? (
              <div className="space-y-1.5">
                <div className="px-2 py-1 text-[11px] text-[#9BA1A6] font-mono truncate">
                  {displayName} ({user?.email || "operator@infernoguard.local"})
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    dispatch(logout());
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-sm bg-[#B91C1C]/15 border border-[#B91C1C] text-xs font-medium text-[#FCA5A5] hover:bg-[#B91C1C]/25 transition-colors duration-100 cursor-pointer"
                >
                  <CustomIcon name="close" size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm bg-[#D94E1F] hover:bg-[#B83E14] text-[#EDEDEC] text-xs font-medium transition-colors duration-100"
              >
                <CustomIcon name="user" size={13} />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
