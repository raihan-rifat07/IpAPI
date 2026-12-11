import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, CircleX, LoaderCircle, Minus } from "lucide-react";
import type { LookupStep } from "@tracker/core/types";
import { fmtMs } from "../lib/utils";

export function Pipeline({ steps }: { steps: LookupStep[] }) {
  return (
    <ul className="space-y-2">
      <AnimatePresence initial={false}>
        {steps.map((step) => (
          <motion.li
            key={step.id}
            layout
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-3 text-sm"
          >
            {step.status === "start" ? (
              <LoaderCircle size={16} className="animate-spin text-muted" />
            ) : step.status === "ok" ? (
              <CircleCheck size={16} className="text-ok" />
            ) : step.status === "fail" ? (
              <CircleX size={16} className="text-bad" />
            ) : (
              <Minus size={16} className="text-dim" />
            )}
            <span className={step.status === "skip" ? "text-dim" : ""}>{step.label}</span>
            {step.detail && <span className="min-w-0 truncate text-xs text-muted">{step.detail}</span>}
            {step.ms !== undefined && <span className="ml-auto font-mono text-xs text-muted">{fmtMs(step.ms)}</span>}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
