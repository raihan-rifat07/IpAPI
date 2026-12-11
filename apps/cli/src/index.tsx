import { readFileSync } from "node:fs";
import { Command, Option } from "commander";
import { COMMON_PORTS, DNS_TYPES, NAME, REPO, VERSION, cidrInfo, convertIP, describeError, parsePortSpec, type Engine, type LookupResult } from "@tracker/core";
import { c, setColor } from "./colors";
import { CONFIG_KEYS, configPath, loadConfig, saveConfig, setKey } from "./config";
import { makeEngine } from "./engine";
import { openWindow } from "./gui";
import { FORMATS, formatAny, formatResults, type Format } from "./output";
import {
  mapBlock,
  renderAsn,
  renderBatch,
  renderBlocklist,
  renderCidr,
  renderCompare,
  renderConvert,
  renderDns,
  renderEmail,
  renderFeeds,
  renderHop,
  renderPing,
  renderPorts,
  renderProviders,
  renderWhois,
} from "./render";
import { spinner } from "./spinner";

interface Globals {
  format?: Format;
  json?: boolean;
  pretty?: boolean;
  color?: boolean;
  strategy?: "local" | "fallback" | "merge";
  lang?: string;
  providers?: string;
  intel?: boolean;
  fresh?: boolean;
  field?: string;
  map?: boolean;
  quiet?: boolean;
}

const program = new Command();
let engine: Engine | undefined;
const eng = (): Engine => (engine ??= makeEngine());

const out = (text: string) => process.stdout.write(`${text}\n`);
const prettyDefault = () => Boolean(process.stdout.isTTY);

function opts(): Globals {
  const g = program.opts<Globals>();
  const saved = loadConfig();
  return { ...g, format: g.json ? "json" : (g.format ?? (saved.format as Format | undefined) ?? "table"), strategy: g.strategy ?? saved.strategy, lang: g.lang ?? saved.lang };
}

function lookupOptions(g: Globals) {
  return { strategy: g.strategy, lang: g.lang, providers: g.providers?.split(",").map((s) => s.trim()).filter(Boolean), intel: g.intel === false ? false : undefined, fresh: g.fresh };
}

function readStdin(): string {
  try {
    return readFileSync(0, "utf8");
  } catch {
    return "";
  }
}

function targetsFrom(args: string[], file?: string): string[] {
  const raw = file ? (file === "-" ? readStdin() : readFileSync(file, "utf8")) : args.length ? args.join("\n") : process.stdin.isTTY ? "" : readStdin();
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("#"));
}

async function run<T>(label: string, task: (tick: (text: string) => void) => Promise<T>): Promise<T> {
  const g = opts();
  const s = spinner(label, !g.quiet && g.format === "table");
  try {
    return await task((text) => s.text(text));
  } finally {
    s.stop();
  }
}

async function lookupMany(targets: string[], g: Globals): Promise<{ results: LookupResult[]; failed: { query: string; error: string }[] }> {
  const e = eng();
  const results: LookupResult[] = [];
  const failed: { query: string; error: string }[] = [];
  await run("looking up", async (tick) => {
    if (targets.length === 1) {
      results.push(await e.lookup(targets[0], { ...lookupOptions(g), onStep: (step) => step.status === "start" && tick(step.label) }));
      return;
    }
    const items = await e.batch(targets, { ...lookupOptions(g), concurrency: 6 }, (i, item) => tick(`${i + 1}/${targets.length} ${item.query}`));
    for (const item of items) "error" in item ? failed.push(item) : results.push(item.result);
  });
  return { results, failed };
}

function wrap(task: (...args: any[]) => Promise<void>) {
  return async (...args: unknown[]) => {
    try {
      await task(...args);
    } catch (error) {
      process.stderr.write(`${c.red("error")} ${describeError(error)}\n`);
      process.exitCode = 1;
    } finally {
      engine?.close();
    }
  };
}

program
  .name("tracker")
  .description(`${NAME} — IP intelligence from your terminal`)
  .version(VERSION, "-v, --version")
  .addOption(new Option("-f, --format <format>", "output format").choices([...FORMATS]))
  .option("-j, --json", "shortcut for --format json")
  .option("--pretty", "pretty-print JSON even when piped")
  .option("--no-color", "disable colors")
  .addOption(new Option("-s, --strategy <mode>", "data strategy").choices(["local", "fallback", "merge"]))
  .option("-l, --lang <code>", "language for place names")
  .option("-p, --providers <ids>", "comma separated provider ids")
  .option("--no-intel", "skip threat intelligence")
  .option("--fresh", "bypass cache")
  .option("--field <path>", "print a single field, e.g. location.city or country_code")
  .option("-m, --map", "draw a world map under the result")
  .option("-q, --quiet", "no spinner")
  .hook("preAction", () => {
    const g = program.opts<Globals>();
    setColor(g.color !== false && !process.env.NO_COLOR && (Boolean(process.stdout.isTTY) || (Boolean(process.env.FORCE_COLOR) && process.env.FORCE_COLOR !== "0")));
  })
  .showHelpAfterError(c.dim("(use --help for usage)"));

program
  .command("lookup [targets...]", { isDefault: true })
  .alias("ip")
  .description("look up IPs, hostnames or ASNs (reads stdin when piped)")
  .option("-i, --input <file>", "read targets from a file, - for stdin")
  .action(
    wrap(async (targets: string[], cmd: { input?: string }) => {
      const g = opts();
      const list = targetsFrom(targets, cmd.input);
      if (!list.length) {
        const result = await run("detecting your address", (tick) => eng().me(undefined, { ...lookupOptions(g), onStep: (s) => s.status === "start" && tick(s.label) }));
        out(formatResults([result], g.format!, { map: g.map, field: g.field, pretty: g.pretty || prettyDefault() }));
        return;
      }
      const { results, failed } = await lookupMany(list, g);
      if (results.length) out(formatResults(results, g.format!, { map: g.map && results.length === 1, field: g.field, pretty: g.pretty || prettyDefault() }));
      if (g.map && results.length > 1 && g.format === "table") {
        const markers = results.filter((r) => r.location.latitude !== undefined).map((r) => ({ lat: r.location.latitude!, lng: r.location.longitude! }));
        out(`\n${mapBlock(markers)}`);
      }
      for (const f of failed) process.stderr.write(`${c.red("✗")} ${f.query}: ${f.error}\n`);
      if (failed.length) process.exitCode = 1;
    }),
  );

program
  .command("me")
  .description("show your own public IP")
  .action(
    wrap(async () => {
      const g = opts();
      const result = await run("detecting your address", () => eng().me(undefined, lookupOptions(g)));
      out(formatResults([result], g.format!, { map: g.map, field: g.field, pretty: g.pretty || prettyDefault() }));
    }),
  );

program
  .command("compare <target>")
  .description("compare every provider side by side")
  .action(
    wrap(async (target: string) => {
      const g = opts();
      const result = await run("asking providers", () => eng().compare(target, { lang: g.lang, providers: lookupOptions(g).providers }));
      out(formatAny(result, g.format!, g.pretty || prettyDefault(), () => renderCompare(result)));
      if (g.map && g.format === "table") {
        const markers = result.reports.filter((r) => r.ok && r.location?.latitude !== undefined).map((r) => ({ lat: r.location!.latitude!, lng: r.location!.longitude! }));
        out(`\n${mapBlock(markers)}`);
      }
    }),
  );

program
  .command("batch [targets...]")
  .description("look up many targets and export the result")
  .option("-i, --input <file>", "file with targets, - for stdin")
  .option("-o, --output <file>", "write to a file instead of stdout")
  .action(
    wrap(async (targets: string[], cmd: { input?: string; output?: string }) => {
      const g = opts();
      const list = targetsFrom(targets, cmd.input);
      if (!list.length) throw new Error("Give targets as arguments, --input <file>, or pipe them in.");
      const { results, failed } = await lookupMany(list, g);
      const format = g.format === "table" && cmd.output ? "csv" : g.format!;
      const text = format === "table" ? renderBatch([...results.map((result) => ({ query: result.query, result })), ...failed]) : formatResults(results, format, { field: g.field, pretty: g.pretty || prettyDefault() });
      if (cmd.output) {
        const { writeFileSync } = await import("node:fs");
        writeFileSync(cmd.output, `${text}\n`);
        process.stderr.write(`${c.green("✓")} wrote ${results.length} rows to ${cmd.output}\n`);
      } else out(text);
      if (failed.length && !cmd.output) for (const f of failed) process.stderr.write(`${c.red("✗")} ${f.query}: ${f.error}\n`);
    }),
  );

program
  .command("dns <host>")
  .description("resolve DNS records")
  .option("-t, --type <types>", `record types (${DNS_TYPES.join(", ")})`)
  .action(
    wrap(async (host: string, cmd: { type?: string }) => {
      const g = opts();
      const result = await run("resolving", () => eng().dns(host, cmd.type?.split(",").map((t) => t.trim().toUpperCase())));
      out(formatAny(result, g.format!, g.pretty || prettyDefault(), () => renderDns(result)));
    }),
  );

program
  .command("whois <target>")
  .description("RDAP registration data for an IP, domain or ASN")
  .action(
    wrap(async (target: string) => {
      const g = opts();
      const result = await run("querying RDAP", () => eng().whois(target));
      out(formatAny(result, g.format!, g.pretty || prettyDefault(), () => renderWhois(result)));
    }),
  );

program
  .command("asn <asn>")
  .description("network details for an autonomous system")
  .action(
    wrap(async (asn: string) => {
      const g = opts();
      const result = await run("querying RIPEstat", () => eng().asn(asn));
      out(formatAny(result, g.format!, g.pretty || prettyDefault(), () => renderAsn(result)));
    }),
  );

program
  .command("blocklist <target>")
  .alias("bl")
  .description("check DNS blocklists and threat feeds")
  .action(
    wrap(async (target: string) => {
      const g = opts();
      const result = await run("checking blocklists", () => eng().blocklist(target));
      out(formatAny(result, g.format!, g.pretty || prettyDefault(), () => renderBlocklist(result)));
      if (result.listed > 0) process.exitCode = 2;
    }),
  );

program
  .command("cidr <block>")
  .description("subnet calculator")
  .action(
    wrap(async (block: string) => {
      const g = opts();
      const result = cidrInfo(block);
      if (!result) throw new Error("Enter a CIDR such as 10.0.0.0/22 or 2001:db8::/48.");
      out(formatAny(result, g.format!, g.pretty || prettyDefault(), () => renderCidr(result)));
    }),
  );

program
  .command("convert <ip>")
  .description("convert an IP between decimal, hex, binary and more")
  .action(
    wrap(async (ip: string) => {
      const g = opts();
      const result = convertIP(ip);
      if (!result) throw new Error("Enter a valid IPv4 or IPv6 address.");
      out(formatAny(result, g.format!, g.pretty || prettyDefault(), () => renderConvert(result)));
    }),
  );

program
  .command("ports <target>")
  .description("TCP connect scan of common or chosen ports")
  .option("--ports <spec>", "e.g. 22,80,443 or 8000-8010")
  .action(
    wrap(async (target: string, cmd: { ports?: string }) => {
      const g = opts();
      const ports = cmd.ports ? parsePortSpec(cmd.ports, 100) : COMMON_PORTS.slice(0, 20);
      if (!ports.length) throw new Error("Give at least one valid port between 1 and 65535.");
      const result = await run("scanning", () => eng().ports(target, ports));
      out(formatAny(result, g.format!, g.pretty || prettyDefault(), () => renderPorts(result)));
    }),
  );

program
  .command("ping <target>")
  .description("TCP connect latency")
  .option("--port <n>", "port", "443")
  .option("-n, --count <n>", "attempts", "4")
  .action(
    wrap(async (target: string, cmd: { port: string; count: string }) => {
      const g = opts();
      const result = await run("pinging", () => eng().ping(target, { port: Number(cmd.port), count: Number(cmd.count) }));
      out(formatAny(result, g.format!, g.pretty || prettyDefault(), () => renderPing(result)));
    }),
  );

program
  .command("trace <target>")
  .description("traceroute with geolocation per hop")
  .action(
    wrap(async (target: string) => {
      const g = opts();
      const hops = [];
      for await (const hop of eng().trace(target)) {
        hops.push(hop);
        if (g.format === "table") out(renderHop(hop));
        else if (g.format === "ndjson") out(JSON.stringify(hop));
      }
      if (g.format === "table" && g.map) {
        const markers = hops.filter((h) => h.location?.latitude !== undefined).map((h) => ({ lat: h.location!.latitude!, lng: h.location!.longitude! }));
        out(`\n${mapBlock(markers)}`);
      } else if (g.format !== "table" && g.format !== "ndjson") out(formatAny(hops, g.format!, g.pretty || prettyDefault(), () => ""));
    }),
  );

program
  .command("email [file]")
  .description("trace the origin of an email from its raw headers (file or stdin)")
  .action(
    wrap(async (file?: string) => {
      const g = opts();
      const raw = file && file !== "-" ? readFileSync(file, "utf8") : readStdin();
      if (!raw.trim()) throw new Error("Pass a file with raw headers or pipe them in.");
      const result = await run("analysing headers", () => eng().email(raw));
      out(formatAny(result, g.format!, g.pretty || prettyDefault(), () => renderEmail(result)));
    }),
  );

program
  .command("providers")
  .description("list data providers and their health")
  .action(
    wrap(async () => {
      const g = opts();
      const items = eng().providers();
      out(formatAny(items, g.format!, g.pretty || prettyDefault(), () => renderProviders(items)));
    }),
  );

program
  .command("feeds")
  .description("threat feed status")
  .option("--refresh", "download feeds now")
  .action(
    wrap(async (cmd: { refresh?: boolean }) => {
      const g = opts();
      if (cmd.refresh) await run("refreshing feeds", () => eng().refreshFeeds());
      const items = eng().feeds();
      out(formatAny(items, g.format!, g.pretty || prettyDefault(), () => renderFeeds(items)));
    }),
  );

program
  .command("config [key] [value]")
  .description(`show or change settings (${CONFIG_KEYS.join(", ")})`)
  .option("--unset", "remove the key")
  .option("--path", "print the config file path")
  .action(
    wrap(async (key: string | undefined, value: string | undefined, cmd: { unset?: boolean; path?: boolean }) => {
      if (cmd.path) {
        out(configPath());
        return;
      }
      const config = loadConfig();
      if (!key) {
        const masked = JSON.parse(JSON.stringify(config), (k, v) => (k && typeof v === "string" && /key|ipinfo|abuse|virus|ipapi/i.test(k) ? `${v.slice(0, 3)}…` : v));
        out(JSON.stringify(masked, null, 2));
        return;
      }
      if (!cmd.unset && value === undefined) throw new Error(`Give a value for ${key} or use --unset.`);
      saveConfig(setKey(config, key, cmd.unset ? undefined : value));
      out(`${c.green("✓")} ${key} ${cmd.unset ? "removed" : "saved"}`);
    }),
  );

program
  .command("serve")
  .description("start the web UI and REST API")
  .option("--port <n>", "port", "8787")
  .option("--host <host>", "host", "127.0.0.1")
  .option("--open", "open the browser")
  .action(
    wrap(async (cmd: { port: string; host: string; open?: boolean }) => {
      const { startServer } = await import("@tracker/server");
      const server = await startServer({ port: Number(cmd.port), host: cmd.host, engine: { feeds: "auto" } });
      out(`${c.bold(NAME)} ${c.dim(`v${VERSION}`)}  ${c.cyan(server.url)}`);
      out(c.dim(server.webDir ? `  web UI from ${server.webDir}` : "  API only — build the web app to enable the UI"));
      if (cmd.open) openWindow(server.url);
      engine = undefined;
      await new Promise<void>((resolve) => {
        const stop = () => {
          void server.close().then(resolve);
        };
        process.once("SIGINT", stop);
        process.once("SIGTERM", stop);
      });
    }),
  );

program
  .command("gui")
  .description("open the desktop-style window")
  .option("--port <n>", "port", "8787")
  .action(
    wrap(async (cmd: { port: string }) => {
      const { startServer } = await import("@tracker/server");
      const server = await startServer({ port: Number(cmd.port), host: "127.0.0.1", fallbackToRandomPort: true, engine: { feeds: "auto" } });
      if (!server.webDir) throw new Error("Web UI is not built. Run: npm run build -w @tracker/web");
      const mode = openWindow(server.url);
      out(`${c.bold(NAME)} ${c.cyan(server.url)} ${c.dim(mode === "app" ? "(app window)" : "(browser)")}`);
      out(c.dim("  press Ctrl+C to quit"));
      await new Promise<void>((resolve) => {
        const stop = () => {
          void server.close().then(resolve);
        };
        process.once("SIGINT", stop);
        process.once("SIGTERM", stop);
      });
    }),
  );

program
  .command("tui")
  .description("full-screen terminal interface")
  .action(
    wrap(async () => {
      if (!process.stdin.isTTY) throw new Error("The terminal UI needs an interactive terminal.");
      const { runTui } = await import("./tui/run");
      await runTui(eng(), opts());
    }),
  );

program.addHelpText("after", `\n${c.dim(`${REPO}`)}\n`);

program.parseAsync(process.argv);
