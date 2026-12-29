export interface SkeletonProps {
  /** Additional Tailwind classes for sizing and layout */
  className?: string;
  /** Shape corner preset (default "sm") */
  radius?: "none" | "sm";
  /** Accessible label when used as a standalone loading placeholder */
  label?: string;
}

export function Skeleton({
  className = "h-4 w-full",
  radius = "sm",
  label,
}: SkeletonProps) {
  const radiusClass = radius === "none" ? "rounded-none" : "rounded-sm";

  return (
    <div
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`animate-skeleton-pulse border border-[#262A2E]/60 ${radiusClass} ${className}`}
    />
  );
}
