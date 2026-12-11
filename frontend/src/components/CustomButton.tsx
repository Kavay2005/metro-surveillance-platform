import React from "react";
import { CustomIcon } from "./CustomIcon";

export interface CustomButtonProps {
  children?: React.ReactNode;
  variant?: "primary" | "danger" | "warning" | "secondary" | "outline" | "ghost";
  size?: "sm" | "md" | "lg";
  icon?: string;
  iconRight?: string;
  disabled?: boolean;
  loading?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  type?: "button" | "submit" | "reset";
}

export function CustomButton({
  children,
  variant = "primary",
  size = "md",
  icon,
  iconRight,
  disabled = false,
  loading = false,
  onClick,
  className = "",
  type = "button",
}: CustomButtonProps) {
  const sizeClasses = {
    sm: "px-3 py-1.5 text-xs font-medium rounded-lg gap-1.5",
    md: "px-4 py-2 text-sm font-semibold rounded-xl gap-2",
    lg: "px-6 py-3 text-base font-bold rounded-xl gap-2.5",
  };

  const variantClasses = {
    primary:
      "bg-blue-600 hover:bg-blue-500 text-white shadow-[0_0_20px_rgba(59,130,246,0.35)] active:scale-[0.98]",
    danger:
      "bg-red-600 hover:bg-red-500 text-white shadow-[0_0_20px_rgba(239,68,68,0.4)] active:scale-[0.98]",
    warning:
      "bg-amber-600 hover:bg-amber-500 text-white shadow-[0_0_20px_rgba(245,158,11,0.35)] active:scale-[0.98]",
    secondary:
      "bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 active:scale-[0.98]",
    outline:
      "bg-transparent border border-white/20 hover:border-white/40 text-slate-200 hover:bg-white/5 active:scale-[0.98]",
    ghost:
      "bg-transparent hover:bg-white/10 text-slate-300 hover:text-white active:scale-[0.98]",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}
    >
      {loading ? (
        <CustomIcon name="refresh" size={16} className="animate-spin" />
      ) : icon ? (
        <CustomIcon name={icon} size={size === "sm" ? 14 : size === "lg" ? 18 : 16} />
      ) : null}

      {children}

      {!loading && iconRight && (
        <CustomIcon name={iconRight} size={size === "sm" ? 14 : size === "lg" ? 18 : 16} />
      )}
    </button>
  );
}
