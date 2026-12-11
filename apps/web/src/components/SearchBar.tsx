import { ArrowRight, LoaderCircle, LocateFixed, Search } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useT } from "../lib/utils";
import { Kbd } from "./ui";

export function SearchBar({
  initial = "",
  onSubmit,
  onMe,
  loading,
  placeholder,
  big,
}: {
  initial?: string;
  onSubmit: (value: string) => void;
  onMe?: () => void;
  loading?: boolean;
  placeholder?: string;
  big?: boolean;
}) {
  const t = useT();
  const [value, setValue] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  const typed = useTypewriter(["8.8.8.8", "github.com", "2606:4700:4700::1111", "AS15169", "cloudflare.com", "1.1.1.1"], Boolean(big) && !placeholder);

  useEffect(() => setValue(initial), [initial]);

  useEffect(() => {
    const focus = () => {
      input.current?.focus();
      input.current?.select();
    };
    const slash = (event: KeyboardEvent) => {
      const el = event.target as HTMLElement;
      if (event.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(el.tagName) && !el.isContentEditable) {
        event.preventDefault();
        focus();
      }
    };
    window.addEventListener("tracker:focus", focus);
    window.addEventListener("keydown", slash);
    return () => {
      window.removeEventListener("tracker:focus", focus);
      window.removeEventListener("keydown", slash);
    };
  }, []);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (value.trim()) onSubmit(value.trim());
  };

  return (
    <form onSubmit={submit} className={`group relative flex items-center rounded-full border border-line2 bg-card transition focus-within:border-fg focus-within:shadow-[0_0_0_4px_var(--card2)] ${big ? "h-16" : "h-12"}`}>
      <Search size={big ? 20 : 17} className="ml-5 shrink-0 text-muted" />
      <input
        ref={input}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder ?? (big && typed ? `${typed}▏` : t("search.placeholder"))}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className={`min-w-0 flex-1 bg-transparent px-4 font-mono outline-none placeholder:font-sans placeholder:text-dim ${big ? "text-lg" : "text-[15px]"}`}
      />
      <span className="mr-2 hidden sm:block">
        <Kbd>/</Kbd>
      </span>
      {onMe && (
        <button type="button" onClick={onMe} className="mr-1 hidden h-[calc(100%-12px)] items-center gap-2 rounded-full px-4 text-sm text-muted transition hover:bg-card2 hover:text-fg md:flex">
          <LocateFixed size={15} />
          {t("search.me")}
        </button>
      )}
      <button
        type="submit"
        className={`mr-1.5 flex shrink-0 items-center gap-2 rounded-full bg-fg font-medium text-bg transition hover:opacity-85 active:scale-95 ${big ? "h-12 px-6 text-[15px]" : "h-9 px-4 text-sm"}`}
      >
        {loading ? <LoaderCircle size={16} className="animate-spin" /> : <ArrowRight size={16} />}
        <span className="hidden sm:inline">{t("search.go")}</span>
      </button>
    </form>
  );
}

function useTypewriter(words: string[], enabled: boolean): string {
  const [text, setText] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let word = 0;
    let char = 0;
    let deleting = false;
    let timer = 0;
    const tick = () => {
      const current = words[word];
      char += deleting ? -1 : 1;
      setText(current.slice(0, char));
      let delay = deleting ? 35 : 85;
      if (!deleting && char === current.length) {
        deleting = true;
        delay = 1400;
      } else if (deleting && char === 0) {
        deleting = false;
        word = (word + 1) % words.length;
        delay = 350;
      }
      timer = window.setTimeout(tick, delay);
    };
    timer = window.setTimeout(tick, 600);
    return () => window.clearTimeout(timer);
  }, [enabled, words]);
  return text;
}
