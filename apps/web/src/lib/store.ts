import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { LookupResult } from "@tracker/core/types";
import type { Change } from "@tracker/core/diff";
import type { Lang } from "./i18n";

export type Theme = "dark" | "light" | "system";
export type Strategy = "fallback" | "merge" | "local";
export type Units = "km" | "mi";

export interface WatchItem {
  target: string;
  addedAt: number;
  last?: LookupResult;
  changes: Change[];
  checkedAt?: number;
  error?: string;
}

interface State {
  lang: Lang;
  theme: Theme;
  strategy: Strategy;
  units: Units;
  history: string[];
  watch: WatchItem[];
  current?: LookupResult;
  paletteOpen: boolean;
  setLang: (lang: Lang) => void;
  setTheme: (theme: Theme) => void;
  setStrategy: (strategy: Strategy) => void;
  setUnits: (units: Units) => void;
  setCurrent: (result?: LookupResult) => void;
  pushHistory: (target: string) => void;
  clearHistory: () => void;
  setPalette: (open: boolean) => void;
  addWatch: (target: string) => void;
  removeWatch: (target: string) => void;
  updateWatch: (target: string, patch: Partial<WatchItem>) => void;
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      lang: "en",
      theme: "dark",
      strategy: "fallback",
      units: "km",
      history: [],
      watch: [],
      paletteOpen: false,
      setLang: (lang) => set({ lang }),
      setTheme: (theme) => set({ theme }),
      setStrategy: (strategy) => set({ strategy }),
      setUnits: (units) => set({ units }),
      setCurrent: (current) => set({ current }),
      pushHistory: (target) => set((s) => ({ history: [target, ...s.history.filter((h) => h !== target)].slice(0, 12) })),
      clearHistory: () => set({ history: [] }),
      setPalette: (paletteOpen) => set({ paletteOpen }),
      addWatch: (target) => set((s) => (s.watch.some((w) => w.target === target) ? s : { watch: [...s.watch, { target, addedAt: Date.now(), changes: [] }] })),
      removeWatch: (target) => set((s) => ({ watch: s.watch.filter((w) => w.target !== target) })),
      updateWatch: (target, patch) => set((s) => ({ watch: s.watch.map((w) => (w.target === target ? { ...w, ...patch } : w)) })),
    }),
    {
      name: "tracker",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ lang: s.lang, theme: s.theme, strategy: s.strategy, units: s.units, history: s.history, watch: s.watch }),
    },
  ),
);
