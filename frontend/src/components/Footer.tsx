import { Link } from "react-router-dom";
import logoImg from "../assets/infernoguard-logo.webp";
import { useAppSelector } from "../hooks/storeHooks";
import { APP_BUILD_VERSION, APP_NAME, STATION_NAME } from "../utils/constants";

export interface FooterProps {
  /** Optional className for container overrides */
  className?: string;
}

export function Footer({ className = "" }: FooterProps) {
  const wsConnected = useAppSelector((state) => state.ui.wsConnected);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);

  const connectionBadge = !isAuthenticated
    ? {
        label: "[AUTH REQUIRED]",
        classes: "bg-[#14171A] text-[#9BA1A6] border-[#262A2E]",
      }
    : wsConnected
    ? {
        label: "[LIVE]",
        classes: "bg-[#15803D]/15 text-[#86EFAC] border-[#15803D]",
      }
    : {
        label: "[RECONNECTING]",
        classes: "bg-[#B45309]/15 text-[#FCD34D] border-[#B45309]",
      };

  return (
    <footer
      className={`w-full border-t border-[#262A2E] bg-[#0D0F11] py-4 px-2 min-[320px]:px-4 sm:px-6 lg:px-8 mt-auto ${className}`}
    >
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs text-[#9BA1A6] min-w-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="w-5 h-5 bg-[#F7F6F2] border border-[#262A2E] p-0.5 rounded-sm shrink-0 flex items-center justify-center">
            <img
              src={logoImg}
              alt={APP_NAME}
              className="w-full h-full object-contain"
            />
          </div>
          <span className="font-semibold text-[#EDEDEC]">{APP_NAME}</span>
          <span className="text-[#6E7681]">|</span>
          <span className="truncate">{STATION_NAME}</span>
          <span className="px-1.5 py-0.5 rounded-sm bg-[#14171A] border border-[#262A2E] font-mono tabular-nums text-[10px] text-[#EDEDEC]">
            {APP_BUILD_VERSION}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] min-w-0">
          <span
            className={`inline-flex items-center px-1.5 py-0.5 rounded-sm border font-mono tabular-nums text-[10px] font-medium ${connectionBadge.classes}`}
          >
            {connectionBadge.label}
          </span>
          <span className="text-[#6E7681]">|</span>
          <span>Edge-Cloud Hybrid Network</span>
          <span className="text-[#6E7681]">|</span>
          <Link
            to="/terms"
            className="text-[#9BA1A6] hover:text-[#EDEDEC] transition-colors duration-100"
          >
            Terms of Service
          </Link>
          <span className="text-[#6E7681]">|</span>
          <Link
            to="/privacy"
            className="text-[#9BA1A6] hover:text-[#EDEDEC] transition-colors duration-100"
          >
            Privacy Policy
          </Link>
        </div>
      </div>
    </footer>
  );
}
