import { clsx, type ClassValue } from "clsx";
import { useEffect, useState } from "react";
import type { RiskLevel } from "@tracker/core/types";
import { translate, type Key } from "./i18n";
import { useStore } from "./store";

export const cn = (...inputs: ClassValue[]) => clsx(inputs);

export function useT() {
  const lang = useStore((s) => s.lang);
  return (key: Key) => translate(lang, key);
}

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function download(name: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}

export const riskTone = (level: RiskLevel): string =>
  level === "low" ? "text-ok" : level === "moderate" ? "text-warn" : "text-bad";

export const riskColor = (level: RiskLevel): string =>
  level === "low" ? "var(--ok)" : level === "moderate" ? "var(--warn)" : "var(--bad)";

export function looksLikeTarget(text: string): boolean {
  const value = text.trim();
  if (!value) return false;
  if (/^[0-9a-f:.]+$/i.test(value) && /[.:]/.test(value)) return true;
  return /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/i.test(value);
}

export const fmtMs = (ms: number | undefined) => (ms === undefined ? "-" : ms >= 1000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.round(ms)}ms`);

export function fmtDistance(km: number, units: "km" | "mi"): string {
  const value = units === "mi" ? km * 0.621371 : km;
  const unit = units === "mi" ? "mi" : "km";
  return value < 10 ? `${value.toFixed(1)} ${unit}` : `${Math.round(value).toLocaleString("en-US")} ${unit}`;
}

export function fmtDuration(minutes: number): string {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
}

export function zoneTime(timezone: string | undefined, now: number, seconds = true): string {
  if (!timezone) return "--:--";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      second: seconds ? "2-digit" : undefined,
      hourCycle: "h23",
    }).format(now);
  } catch {
    return "--:--";
  }
}

export function ago(timestamp: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - timestamp) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
