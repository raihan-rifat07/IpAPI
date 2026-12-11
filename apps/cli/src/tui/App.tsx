import { useEffect, useRef, useState } from "react";
import { Box, Text, useApp, useInput } from "ink";
import { COMMON_PORTS, describeError, type Engine, type LookupResult } from "@tracker/core";
import { c } from "../colors";
import { flagEmoji, riskColor } from "../fmt";
import { renderMap } from "../map";
import { renderAsn, renderBlocklist, renderCompare, renderDns, renderLookup, renderPorts, renderProviders, renderWhois } from "../render";

interface Props {
  engine: Engine;
  defaults: { strategy?: "local" | "fallback" | "merge"; lang?: string };
  name: string;
  version: string;
}

const TABS = ["Lookup", "Compare", "DNS", "Whois", "ASN", "Blocklist", "Ports", "Providers"] as const;
type Tab = (typeof TABS)[number];

const HINT: Record<Tab, string> = {
  Lookup: "IP, domain or ASN — empty for your own IP",
  Compare: "IP or domain",
  DNS: "domain",
  Whois: "IP, domain or ASN",
  ASN: "AS number",
  Blocklist: "IP or domain",
  Ports: "host or IP",
  Providers: "enter to refresh",
};

export function App({ engine, defaults, name, version }: Props) {
  const { exit } = useApp();
  const stdout = process.stdout;
  const [cols, setCols] = useState(stdout.columns ?? 100);
  const [rows, setRows] = useState(stdout.rows ?? 30);
  const [tab, setTab] = useState<Tab>("Lookup");
  const [value, setValue] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const [last, setLast] = useState<LookupResult | null>(null);
  const run = useRef(0);

  useEffect(() => {
    const onResize = () => {
      setCols(stdout.columns ?? 100);
      setRows(stdout.rows ?? 30);
    };
    stdout.on("resize", onResize);
    return () => {
      stdout.off("resize", onResize);
    };
  }, [stdout]);

  const execute = async (target: string) => {
    const id = ++run.current;
    setBusy(tab === "Providers" ? "refreshing" : target || "your address");
    try {
      let text = "";
      let lookup: LookupResult | null = null;
      const lo = { strategy: defaults.strategy, lang: defaults.lang };
      if (tab === "Lookup") {
        lookup = target ? await engine.lookup(target, lo) : await engine.me(undefined, lo);
        text = renderLookup(lookup);
      } else if (tab === "Compare") text = renderCompare(await engine.compare(target, { lang: defaults.lang }));
      else if (tab === "DNS") text = renderDns(await engine.dns(target));
      else if (tab === "Whois") text = renderWhois(await engine.whois(target));
      else if (tab === "ASN") text = renderAsn(await engine.asn(target));
      else if (tab === "Blocklist") text = renderBlocklist(await engine.blocklist(target));
      else if (tab === "Ports") text = renderPorts(await engine.ports(target, COMMON_PORTS.slice(0, 20)));
      else text = renderProviders(engine.providers());
      if (id !== run.current) return;
      setBody(text);
      setLast(lookup);
      if (target) setHistory((h) => [target, ...h.filter((x) => x !== target)].slice(0, 30));
    } catch (error) {
      if (id === run.current) {
        setBody(c.red(`  ${describeError(error)}`));
        setLast(null);
      }
    } finally {
      if (id === run.current) setBusy(null);
    }
  };

  useInput((input, key) => {
    if (key.escape || (key.ctrl && input === "c")) return exit();
    if (key.tab) {
      const step = key.shift ? TABS.length - 1 : 1;
      setTab((t) => TABS[(TABS.indexOf(t) + step) % TABS.length]);
      setBody("");
      setLast(null);
      return;
    }
    if (key.return) {
      if (!busy) void execute(value.trim());
      return;
    }
    if (key.upArrow && history.length) {
      const next = Math.min(history.length - 1, cursor + 1);
      setCursor(next);
      setValue(history[next]);
      return;
    }
    if (key.downArrow) {
      const next = Math.max(-1, cursor - 1);
      setCursor(next);
      setValue(next === -1 ? "" : history[next]);
      return;
    }
    if (key.backspace || key.delete) return setValue((v) => v.slice(0, -1));
    if (key.ctrl && input === "u") return setValue("");
    if (key.ctrl && input === "l") return setBody("");
    if (input && !key.ctrl && !key.meta) setValue((v) => v + input.replace(/[\r\n]/g, ""));
  });

  const mapCols = Math.min(Math.max(30, cols - 4), 96);
  const mapRows = Math.max(5, Math.min(16, Math.floor(rows * 0.24)));
  const markers = last?.location.latitude !== undefined ? [{ lat: last.location.latitude, lng: last.location.longitude! }] : [];
  const bodyLines = body ? body.split("\n") : [];
  const bodyBudget = Math.max(4, rows - 7 - (tab === "Lookup" ? mapRows + 1 : 0));
  const shown = bodyLines.slice(0, bodyBudget);
  const paint = last ? riskColor(last.security.level) : c.dim;

  return (
    <Box flexDirection="column" width={cols} height={rows}>
      <Box>
        <Text>{c.bold(` ◉ ${name.toLowerCase()} `)}</Text>
        <Text>{c.dim(`v${version}`)}</Text>
        <Box flexGrow={1} />
        {last ? <Text>{`${flagEmoji(last.location.countryCode)} ${last.ip} ${paint(`${last.security.score}/100`)} `}</Text> : null}
      </Box>
      <Box>
        {TABS.map((t) => (
          <Text key={t}>{t === tab ? c.inverse(c.bold(` ${t} `)) : c.dim(` ${t} `)}</Text>
        ))}
      </Box>
      <Text>{c.dim("─".repeat(cols))}</Text>
      <Box>
        <Text>{c.cyan(" ❯ ")}</Text>
        <Text>{value}</Text>
        <Text>{c.inverse(" ")}</Text>
        {value ? null : <Text>{c.dim(` ${HINT[tab]}`)}</Text>}
        <Box flexGrow={1} />
        {busy ? <Text>{c.yellow(`⠶ ${busy} `)}</Text> : null}
      </Box>
      <Text>{c.dim("─".repeat(cols))}</Text>
      <Box flexDirection="column" flexGrow={1}>
        {shown.length ? shown.map((line, i) => <Text key={i} wrap="truncate-end">{line}</Text>) : <Text>{c.dim("  press enter to run")}</Text>}
        {bodyLines.length > shown.length ? <Text>{c.dim(`  … ${bodyLines.length - shown.length} more lines — enlarge the window`)}</Text> : null}
        {tab === "Lookup" && markers.length ? (
          <Box flexDirection="column" marginTop={1}>
            {renderMap(mapCols, mapRows, markers).map((row, i) => (
              <Text key={i}>{`  ${row}`}</Text>
            ))}
          </Box>
        ) : null}
      </Box>
      <Text>{c.dim(" tab switch · enter run · ↑↓ history · ctrl+u clear · esc quit")}</Text>
    </Box>
  );
}
