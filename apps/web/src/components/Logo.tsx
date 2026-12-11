import { cn } from "../lib/utils";

export function LogoMark({ size = 28, className, spin = true }: { size?: number; className?: string; spin?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={cn("shrink-0", className)} aria-hidden>
      <circle cx="32" cy="32" r="16" stroke="currentColor" strokeWidth="4" />
      <g style={{ transformOrigin: "32px 32px", transformBox: "view-box", animation: spin ? "spin 18s linear infinite" : undefined }}>
        <ellipse cx="32" cy="32" rx="26" ry="9.5" stroke="currentColor" strokeWidth="3" transform="rotate(-28 32 32)" />
        <circle cx="52.6" cy="22.4" r="3.6" fill="currentColor" transform="rotate(-28 32 32) translate(0 0)" />
      </g>
      <circle cx="32" cy="32" r="4.5" fill="currentColor" />
    </svg>
  );
}

export function Logo({ className, size = 26 }: { className?: string; size?: number }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={size} />
      <span className="text-[15px] font-semibold tracking-[0.18em] uppercase">Tracker</span>
    </span>
  );
}
