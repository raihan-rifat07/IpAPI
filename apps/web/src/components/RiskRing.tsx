import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useEffect } from "react";
import type { RiskLevel } from "@tracker/core/types";
import { riskColor } from "../lib/utils";

export function RiskRing({ score, level, size = 96, label }: { score: number; level: RiskLevel; size?: number; label?: string }) {
  const radius = size / 2 - 7;
  const circumference = 2 * Math.PI * radius;
  const value = useMotionValue(0);
  const dash = useTransform(value, (v) => circumference * (1 - v / 100));
  const text = useTransform(value, (v) => Math.round(v).toString());
  useEffect(() => {
    const controls = animate(value, score, { duration: 1.2, ease: [0.22, 1, 0.36, 1] });
    return () => controls.stop();
  }, [score, value]);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line)" strokeWidth="6" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={riskColor(level)}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          style={{ strokeDashoffset: dash }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.span className="text-2xl font-semibold tabular-nums leading-none">{text}</motion.span>
        {label && <span className="mt-1 text-[10px] uppercase tracking-widest text-muted">{label}</span>}
      </div>
    </div>
  );
}
