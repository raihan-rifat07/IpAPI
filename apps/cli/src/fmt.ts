import type { RiskLevel } from "@tracker/core";
import { c } from "./colors";

const ANSI = /\u001b\[[0-9;]*m/g;

export const visible = (text: string): number => {
  let width = 0;
  for (const ch of text.replace(ANSI, "")) width += ch.codePointAt(0)! > 0x1f000 ? 2 : 1;
  return width;
};

export const padEnd = (text: string, width: number): string => text + " ".repeat(Math.max(0, width - visible(text)));
export const padStart = (text: string, width: number): string => " ".repeat(Math.max(0, width - visible(text))) + text;

export const clip = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export const flagEmoji = (code?: string): string =>
  code && /^[A-Za-z]{2}$/.test(code) ? String.fromCodePoint(...[...code.toUpperCase()].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : "";

export function riskColor(level: RiskLevel): (text: string) => string {
  return level === "low" ? c.green : level === "moderate" ? c.yellow : c.red;
}

export function bar(value: number, max: number, width = 10): string {
  const filled = Math.max(0, Math.min(width, Math.round((value / max) * width)));
  return "▰".repeat(filled) + c.dim("▱".repeat(width - filled));
}

export function rule(width: number): string {
  return c.dim("─".repeat(width));
}

export function kv(label: string, value: string | undefined, width = 10): string | undefined {
  return value === undefined || value === "" ? undefined : `  ${c.dim(padEnd(label, width))}${value}`;
}

export function lines(...items: (string | undefined | false)[]): string {
  return items.filter((x): x is string => typeof x === "string").join("\n");
}

export function table(rows: string[][], headers?: string[]): string {
  const all = headers ? [headers, ...rows] : rows;
  const widths = all[0].map((_, i) => Math.max(...all.map((r) => visible(r[i] ?? ""))));
  const render = (row: string[], head = false) => "  " + row.map((cell, i) => (head ? c.dim(padEnd(cell, widths[i])) : padEnd(cell, widths[i]))).join("  ").trimEnd();
  return [...(headers ? [render(headers, true)] : []), ...rows.map((r) => render(r))].join("\n");
}
