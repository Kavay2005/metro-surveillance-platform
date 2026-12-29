import React from "react";
import { CustomIcon } from "./CustomIcon";

export interface CustomButtonProps {
  /** Button label or inner nodes */
  children?: React.ReactNode;
  /** Visual button intent variant */
  variant?: "primary" | "danger" | "warning" | "secondary" | "outline" | "ghost";
  /** Button padding and typography scale */
  size?: "sm" | "md" | "lg";
  /** Optional leading icon key for CustomIcon */
  icon?: string;
  /** Optional trailing icon key for CustomIcon */
  iconRight?: string;
  /** Disables interaction when true */
  disabled?: boolean;
  /** Replaces leading icon with spinner and blocks clicks */
  loading?: boolean;
  /** Click handler */
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  /** Optional utility class overrides */
  className?: string;
  /** Native button type attribute */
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
  const sizeClasses: Record<NonNullable<CustomButtonProps["size"]>, string> = {
    sm: "px-2.5 py-1.5 text-xs font-medium rounded-sm gap-1.5",
    md: "px-3.5 py-2 text-xs sm:text-sm font-medium rounded-sm gap-2",
    lg: "px-5 py-2.5 text-sm sm:text-base font-semibold rounded-sm gap-2",
  };

  const variantClasses: Record<NonNullable<CustomButtonProps["variant"]>, string> = {
    primary:
      "bg-[#D94E1F] hover:bg-[#B83E14] text-[#EDEDEC] border border-[#D94E1F]",
    danger:
      "bg-[#B91C1C] hover:bg-[#991B1B] text-[#EDEDEC] border border-[#B91C1C]",
    warning:
      "bg-[#B45309] hover:bg-[#92400E] text-[#EDEDEC] border border-[#B45309]",
    secondary:
      "bg-[#1A1E23] hover:bg-[#262A2E] text-[#EDEDEC] border border-[#262A2E]",
    outline:
      "bg-transparent border border-[#262A2E] hover:border-[#6E7681] hover:bg-[#1A1E23] text-[#EDEDEC]",
    ghost:
      "bg-transparent border border-transparent hover:bg-[#1A1E23] text-[#9BA1A6] hover:text-[#EDEDEC]",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center transition-colors duration-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none min-w-0 ${sizeClasses[size]} ${variantClasses[variant]} ${className}`}
    >
      {loading ? (
        <CustomIcon name="refresh" size={15} className="animate-spin" />
      ) : icon ? (
        <CustomIcon name={icon} size={size === "sm" ? 13 : size === "lg" ? 17 : 15} />
      ) : null}

      {children}

      {!loading && iconRight && (
        <CustomIcon name={iconRight} size={size === "sm" ? 13 : size === "lg" ? 17 : 15} />
      )}
    </button>
  );
}
