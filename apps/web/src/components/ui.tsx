import { motion, type HTMLMotionProps } from "motion/react";
import { Check, Copy, type LucideIcon } from "lucide-react";
import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type MouseEvent, type ReactNode } from "react";
import { copyText, cn } from "../lib/utils";
import { toast } from "sonner";

export function spot(event: MouseEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

interface CardProps extends Omit<HTMLMotionProps<"section">, "title" | "children"> {
  children?: ReactNode;
  title?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  index?: number;
  pad?: boolean;
}

export function Card({ title, icon: Icon, action, index = 0, pad = true, className, children, ...rest }: CardProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: Math.min(index * 0.05, 0.4), ease: [0.22, 1, 0.36, 1] }}
      onMouseMove={spot}
      className={cn("spot rounded-2xl border border-line bg-card", className)}
      {...rest}
    >
      {(title || action) && (
        <header className="flex items-center justify-between gap-3 px-5 pt-4">
          <h3 className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">
            {Icon && <Icon size={14} strokeWidth={1.75} />}
            {title}
          </h3>
          {action}
        </header>
      )}
      <div className={cn(pad && "px-5 pb-5 pt-3")}>{children}</div>
    </motion.section>
  );
}

export function Row({ label, value, mono, copy }: { label: ReactNode; value?: ReactNode; mono?: boolean; copy?: string }) {
  if (value === undefined || value === null || value === "") return null;
  const body = (
    <span className={cn("min-w-0 truncate text-right text-sm", mono && "font-mono text-[13px]")}>{value}</span>
  );
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2 last:border-0">
      <span className="shrink-0 text-[13px] text-muted">{label}</span>
      {copy ? (
        <button
          type="button"
          className="min-w-0 cursor-copy hover:opacity-70"
          onClick={async () => {
            if (await copyText(copy)) toast.success(copy.length > 40 ? "Copied" : `Copied ${copy}`);
          }}
        >
          {body}
        </button>
      ) : (
        body
      )}
    </div>
  );
}

export function Chip({ children, tone = "neutral", className }: { children: ReactNode; tone?: "neutral" | "ok" | "warn" | "bad" | "solid"; className?: string }) {
  const tones = {
    neutral: "border-line text-muted",
    ok: "border-ok/40 text-ok",
    warn: "border-warn/40 text-warn",
    bad: "border-bad/40 text-bad",
    solid: "border-fg bg-fg text-bg",
  };
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium", tones[tone], className)}>{children}</span>;
}

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "solid" | "ghost" | "outline";
  icon?: LucideIcon;
  size?: "sm" | "md";
}

export function Btn({ variant = "outline", icon: Icon, size = "md", className, children, ...rest }: BtnProps) {
  const variants = {
    solid: "bg-fg text-bg hover:opacity-85",
    outline: "border border-line2 hover:bg-card2",
    ghost: "hover:bg-card2",
  };
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-medium transition active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40",
        size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-5 text-sm",
        variants[variant],
        className,
      )}
      {...rest}
    >
      {Icon && <Icon size={size === "sm" ? 14 : 16} strokeWidth={1.9} />}
      {children}
    </button>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-line2 bg-card px-1.5 py-0.5 font-mono text-[11px] text-muted">{children}</kbd>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-card2", className)} />;
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-xl border border-line2 bg-card px-4 text-sm outline-none transition placeholder:text-dim focus:border-fg",
        className,
      )}
      {...rest}
    />
  );
}

export function Segmented<T extends string>({
  id,
  value,
  onChange,
  options,
  className,
}: {
  id: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: ReactNode; icon?: LucideIcon }[];
  className?: string;
}) {
  return (
    <div className={cn("relative inline-flex rounded-full border border-line bg-card p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn("relative z-10 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors", value === o.value ? "text-bg" : "text-muted hover:text-fg")}
        >
          {value === o.value && <motion.span layoutId={`${id}-pill`} className="absolute inset-0 -z-10 rounded-full bg-fg" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
          {o.icon && <o.icon size={13} strokeWidth={2} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function CopyBtn({ text, className }: { text: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label="Copy"
      className={cn("inline-flex size-7 items-center justify-center rounded-full text-muted transition hover:bg-card2 hover:text-fg", className)}
      onClick={async () => {
        if (await copyText(text)) {
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        }
      }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />}
    </button>
  );
}

export function Flag({ code, className, square, size }: { code?: string; className?: string; square?: boolean; size?: number }) {
  if (!code || !/^[a-z]{2}$/i.test(code)) return null;
  return <span className={cn("fi rounded-sm", square && "fis", `fi-${code.toLowerCase()}`, className)} style={size ? { fontSize: size } : undefined} />;
}

export function PageHead({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-[15px] text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}
