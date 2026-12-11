import { AnimatePresence, motion } from "motion/react";
import { Braces, Command, Compass, Eye, GitCompareArrows, Languages, Layers, Monitor, Moon, Route, Sun, Wrench, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { SiGithub } from "react-icons/si";
import { LANGS, type Key, type Lang } from "../lib/i18n";
import { useStore, type Theme } from "../lib/store";
import { cn, useT } from "../lib/utils";
import { Logo } from "./Logo";

const ITEMS: { to: string; key: Key; icon: LucideIcon; match: string }[] = [
  { to: "/", key: "nav.explorer", icon: Compass, match: "/" },
  { to: "/compare", key: "nav.compare", icon: GitCompareArrows, match: "/compare" },
  { to: "/trace", key: "nav.trace", icon: Route, match: "/trace" },
  { to: "/batch", key: "nav.batch", icon: Layers, match: "/batch" },
  { to: "/tools", key: "nav.tools", icon: Wrench, match: "/tools" },
  { to: "/watch", key: "nav.watch", icon: Eye, match: "/watch" },
  { to: "/api", key: "nav.api", icon: Braces, match: "/api" },
];

const THEMES: { value: Theme; icon: LucideIcon }[] = [
  { value: "dark", icon: Moon },
  { value: "light", icon: Sun },
  { value: "system", icon: Monitor },
];

export function Navbar() {
  const t = useT();
  const { pathname } = useLocation();
  const lang = useStore((s) => s.lang);
  const setLang = useStore((s) => s.setLang);
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const setPalette = useStore((s) => s.setPalette);
  const [langOpen, setLangOpen] = useState(false);
  const ThemeIcon = THEMES.find((x) => x.value === theme)!.icon;
  const isActive = (match: string) => (match === "/" ? pathname === "/" || pathname.startsWith("/ip") : pathname.startsWith(match));

  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-3 sm:top-5">
      <motion.nav
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className="glass pointer-events-auto relative flex max-w-full items-center gap-0.5 rounded-full border border-line2 py-1.5 pl-3 pr-1.5 sm:gap-1 sm:pl-4 shadow-[0_8px_40px_-12px_rgba(0,0,0,0.6)]"
      >
        <NavLink to="/" className="mr-1 flex items-center sm:mr-2" aria-label="Tracker">
          <Logo className="[&>span:last-child]:hidden sm:[&>span:last-child]:inline" size={24} />
        </NavLink>
        <div className="flex items-center">
          {ITEMS.map((item) => {
            const active = isActive(item.match);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={t(item.key)}
                className={cn("relative flex h-9 items-center gap-2 rounded-full px-2 text-[13px] sm:px-3 font-medium transition-colors", active ? "text-bg" : "text-muted hover:text-fg")}
              >
                {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-fg" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
                <item.icon size={16} strokeWidth={1.9} className="relative" />
                <span className="relative hidden lg:inline">{t(item.key)}</span>
              </NavLink>
            );
          })}
        </div>
        <span className="mx-1.5 hidden h-5 w-px bg-line2 sm:block" />
        <div className="flex items-center">
          <button type="button" onClick={() => setPalette(true)} className="hidden h-9 items-center gap-2 rounded-full px-3 text-[13px] text-muted transition hover:bg-card2 hover:text-fg md:flex" aria-label={t("act.palette")}>
            <Command size={15} />
            <span className="font-mono text-[11px]">K</span>
          </button>
          <div className="relative">
            <button type="button" onClick={() => setLangOpen((v) => !v)} className="flex size-8 items-center justify-center rounded-full text-muted transition hover:bg-card2 hover:text-fg sm:size-9" aria-label={t("settings.language")}>
              <Languages size={16} />
            </button>
            <AnimatePresence>
              {langOpen && (
                <motion.ul
                  initial={{ opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  className="glass absolute right-0 top-11 w-44 overflow-hidden rounded-2xl border border-line2 p-1.5"
                >
                  {(Object.keys(LANGS) as Lang[]).map((code) => (
                    <li key={code}>
                      <button
                        type="button"
                        onClick={() => {
                          setLang(code);
                          setLangOpen(false);
                        }}
                        className={cn("flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm transition hover:bg-card2", lang === code && "bg-card2")}
                      >
                        <span>{LANGS[code].native}</span>
                        <span className="font-mono text-[11px] uppercase text-muted">{code}</span>
                      </button>
                    </li>
                  ))}
                </motion.ul>
              )}
            </AnimatePresence>
          </div>
          <button
            type="button"
            onClick={() => setTheme(THEMES[(THEMES.findIndex((x) => x.value === theme) + 1) % THEMES.length].value)}
            className="flex size-8 items-center justify-center rounded-full text-muted transition hover:bg-card2 hover:text-fg sm:size-9"
            aria-label={t("settings.theme")}
            title={t(`theme.${theme}` as Key)}
          >
            <ThemeIcon size={16} />
          </button>
          <a href="https://github.com/raihan-rifat07/IpAPI" target="_blank" rel="noreferrer" className="flex size-8 items-center justify-center rounded-full text-muted transition hover:bg-card2 hover:text-fg sm:size-9" aria-label="GitHub">
            <SiGithub size={16} />
          </a>
        </div>
      </motion.nav>
    </header>
  );
}
