import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { ActionBar } from "./components/ActionBar";
import { CommandPalette } from "./components/CommandPalette";
import { LogoMark } from "./components/Logo";
import { Navbar } from "./components/Navbar";
import { LANGS } from "./lib/i18n";
import { useStore } from "./lib/store";
import { useResolvedTheme } from "./lib/theme";
import Api from "./pages/Api";
import Batch from "./pages/Batch";
import Compare from "./pages/Compare";
import Explorer from "./pages/Explorer";
import Og from "./pages/Og";
import Tools from "./pages/Tools";
import Trace from "./pages/Trace";
import Watch from "./pages/Watch";

export function App() {
  const location = useLocation();
  const lang = useStore((s) => s.lang);
  const theme = useResolvedTheme();
  const [splash, setSplash] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setSplash(false), 1100);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.lang = lang;
    document.documentElement.dir = LANGS[lang].dir;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#000000" : "#ffffff");
  }, [theme, lang]);

  if (location.pathname === "/og") return <Og />;

  const section = location.pathname.split("/")[1] || "home";
  const sectionKey = section === "ip" ? "home" : section;

  return (
    <>
      <AnimatePresence>
        {splash && (
          <motion.div key="splash" className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-bg" exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
            <motion.div initial={{ scale: 0.6, opacity: 0, rotate: -90 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
              <LogoMark size={72} />
            </motion.div>
            <div className="flex overflow-hidden text-sm font-semibold uppercase tracking-[0.5em]">
              {"TRACKER".split("").map((ch, i) => (
                <motion.span key={i} initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.25 + i * 0.05, duration: 0.4, ease: [0.22, 1, 0.36, 1] }}>
                  {ch}
                </motion.span>
              ))}
            </div>
            <motion.div className="h-px w-40 origin-left bg-fg" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.3, duration: 0.7, ease: "easeInOut" }} />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="bg-stage" />
      <Navbar />
      <main className="mx-auto w-full max-w-7xl px-4 pb-36 pt-28 sm:px-6 sm:pt-32">
        <AnimatePresence mode="wait">
          <motion.div key={sectionKey} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
            <Routes location={location}>
              <Route path="/" element={<Explorer />} />
              <Route path="/ip/:target" element={<Explorer />} />
              <Route path="/compare/:target?" element={<Compare />} />
              <Route path="/trace/:target?" element={<Trace />} />
              <Route path="/batch" element={<Batch />} />
              <Route path="/tools/:tab?" element={<Tools />} />
              <Route path="/watch" element={<Watch />} />
              <Route path="/api" element={<Api />} />
              <Route path="*" element={<Explorer />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>
      <ActionBar />
      <CommandPalette />
      <Toaster theme={theme} position="top-center" toastOptions={{ style: { background: "var(--bg)", color: "var(--fg)", border: "1px solid var(--line2)", borderRadius: "999px" } }} />
    </>
  );
}
