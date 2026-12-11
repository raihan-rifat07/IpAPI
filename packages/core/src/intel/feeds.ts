import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fetchText } from "../http";
import { parseCidr } from "../net/cidr";
import { parseIP, type ParsedIP } from "../net/ip";
import type { CloudInfo, FeedCategory, FeedHit, FeedStatus } from "../types";

type Parser = "plain" | "dshield" | "aws" | "gcp" | "fastly";

export type FeedMode = "off" | "cache" | "auto";

export interface FeedDef {
  id: string;
  name: string;
  category: FeedCategory;
  urls: string[];
  parser: Parser;
  provider?: string;
}

export const FEEDS: FeedDef[] = [
  { id: "spamhaus-drop", name: "Spamhaus DROP", category: "attacker", urls: ["https://www.spamhaus.org/drop/drop.txt"], parser: "plain" },
  { id: "spamhaus-dropv6", name: "Spamhaus DROPv6", category: "attacker", urls: ["https://www.spamhaus.org/drop/dropv6.txt"], parser: "plain" },
  { id: "dshield", name: "DShield attackers", category: "attacker", urls: ["https://feeds.dshield.org/block.txt"], parser: "dshield" },
  { id: "feodo", name: "Feodo Tracker C2", category: "malware", urls: ["https://feodotracker.abuse.ch/downloads/ipblocklist.txt"], parser: "plain" },
  { id: "cins", name: "CINS Army", category: "attacker", urls: ["https://cinsscore.com/list/ci-badguys.txt"], parser: "plain" },
  { id: "binarydefense", name: "Binary Defense", category: "attacker", urls: ["https://www.binarydefense.com/banlist.txt"], parser: "plain" },
  { id: "blocklist-de", name: "blocklist.de", category: "attacker", urls: ["https://lists.blocklist.de/lists/all.txt"], parser: "plain" },
  { id: "greensnow", name: "GreenSnow", category: "attacker", urls: ["https://blocklist.greensnow.co/greensnow.txt"], parser: "plain" },
  { id: "firehol-l1", name: "FireHOL Level 1", category: "attacker", urls: ["https://raw.githubusercontent.com/firehol/blocklist-ipsets/master/firehol_level1.netset"], parser: "plain" },
  { id: "tor-exit", name: "Tor exit nodes", category: "tor", urls: ["https://check.torproject.org/torbulkexitlist"], parser: "plain" },
  { id: "x4b-vpn", name: "VPN ranges", category: "vpn", urls: ["https://raw.githubusercontent.com/X4BNet/lists_vpn/main/output/vpn/ipv4.txt"], parser: "plain" },
  { id: "x4b-datacenter", name: "Datacenter ranges", category: "datacenter", urls: ["https://raw.githubusercontent.com/X4BNet/lists_vpn/main/output/datacenter/ipv4.txt"], parser: "plain" },
  { id: "aws", name: "AWS ranges", category: "cloud", urls: ["https://ip-ranges.amazonaws.com/ip-ranges.json"], parser: "aws", provider: "Amazon AWS" },
  { id: "gcp", name: "Google Cloud ranges", category: "cloud", urls: ["https://www.gstatic.com/ipranges/cloud.json"], parser: "gcp", provider: "Google Cloud" },
  { id: "cloudflare", name: "Cloudflare ranges", category: "cloud", urls: ["https://www.cloudflare.com/ips-v4", "https://www.cloudflare.com/ips-v6"], parser: "plain", provider: "Cloudflare" },
  { id: "fastly", name: "Fastly ranges", category: "cloud", urls: ["https://api.fastly.com/public-ip-list"], parser: "fastly", provider: "Fastly" },
];

class RangeIndex {
  private v4: { start: number; end: number; meta?: string }[] = [];
  private v6: { start: bigint; end: bigint; meta?: string }[] = [];
  private v4Starts = new Float64Array(0);

  get size(): number {
    return this.v4.length + this.v6.length;
  }

  add(start: ParsedIP, end: ParsedIP, meta?: string): void {
    if (start.version === 4) this.v4.push({ start: Number(start.value), end: Number(end.value), meta });
    else this.v6.push({ start: start.value, end: end.value, meta });
  }

  addCidr(text: string, meta?: string): void {
    const cidr = parseCidr(text);
    if (!cidr) return;
    this.add({ version: cidr.version, value: cidr.network }, { version: cidr.version, value: cidr.last }, meta);
  }

  finalize(): this {
    this.v4.sort((a, b) => a.start - b.start);
    this.v6.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
    this.v4Starts = Float64Array.from(this.v4, (r) => r.start);
    return this;
  }

  find(ip: ParsedIP): { meta?: string } | undefined {
    if (ip.version === 4) {
      const target = Number(ip.value);
      let lo = 0;
      let hi = this.v4Starts.length - 1;
      let idx = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (this.v4Starts[mid] <= target) {
          idx = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      let best: { meta?: string } | undefined;
      let bestSize = Infinity;
      for (let i = idx, steps = 0; i >= 0 && steps < 256; i--, steps++) {
        const r = this.v4[i];
        if (r.end >= target && r.end - r.start < bestSize) {
          bestSize = r.end - r.start;
          best = { meta: r.meta };
        }
      }
      return best;
    }
    let best: { meta?: string } | undefined;
    let bestSize: bigint | undefined;
    for (const r of this.v6) {
      if (r.start <= ip.value && r.end >= ip.value) {
        const size = r.end - r.start;
        if (bestSize === undefined || size < bestSize) {
          bestSize = size;
          best = { meta: r.meta };
        }
      }
    }
    return best;
  }
}

function lineTokens(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split(/[#;]/)[0].trim();
    if (line) out.push(line.split(/\s+/)[0]);
  }
  return out;
}

export function buildIndex(def: FeedDef, texts: string[]): RangeIndex {
  const index = new RangeIndex();
  for (const text of texts) {
    if (def.parser === "plain") {
      for (const token of lineTokens(text)) {
        if (token.includes("/")) index.addCidr(token, def.provider);
        else {
          const ip = parseIP(token);
          if (ip) index.add(ip, ip, def.provider);
        }
      }
    } else if (def.parser === "dshield") {
      for (const raw of text.split(/\r?\n/)) {
        if (!raw || raw.startsWith("#")) continue;
        const cols = raw.split("\t");
        const start = cols[0] ? parseIP(cols[0].trim()) : null;
        const end = cols[1] ? parseIP(cols[1].trim()) : null;
        if (start && end) index.add(start, end);
      }
    } else if (def.parser === "aws") {
      const data = JSON.parse(text) as {
        prefixes?: { ip_prefix: string; region: string; service: string }[];
        ipv6_prefixes?: { ipv6_prefix: string; region: string; service: string }[];
      };
      const rows = [
        ...(data.prefixes ?? []).map((p) => ({ cidr: p.ip_prefix, region: p.region, service: p.service })),
        ...(data.ipv6_prefixes ?? []).map((p) => ({ cidr: p.ipv6_prefix, region: p.region, service: p.service })),
      ];
      const ordered = [...rows.filter((r) => r.service === "AMAZON"), ...rows.filter((r) => r.service !== "AMAZON")];
      for (const r of ordered) index.addCidr(r.cidr, `${def.provider}|${r.region}|${r.service}`);
    } else if (def.parser === "gcp") {
      const data = JSON.parse(text) as { prefixes?: { ipv4Prefix?: string; ipv6Prefix?: string; service?: string; scope?: string }[] };
      for (const p of data.prefixes ?? []) {
        const cidr = p.ipv4Prefix ?? p.ipv6Prefix;
        if (cidr) index.addCidr(cidr, `${def.provider}|${p.scope ?? ""}|${p.service ?? ""}`);
      }
    } else if (def.parser === "fastly") {
      const data = JSON.parse(text) as { addresses?: string[]; ipv6_addresses?: string[] };
      for (const cidr of [...(data.addresses ?? []), ...(data.ipv6_addresses ?? [])]) index.addCidr(cidr, def.provider);
    }
  }
  return index.finalize();
}

interface FeedState {
  def: FeedDef;
  index?: RangeIndex;
  entries: number;
  updatedAt?: number;
  state: FeedStatus["state"];
  error?: string;
}

export interface FeedStoreOptions {
  dataDir: string;
  refreshHours: number;
  mode: FeedMode;
  only?: string[];
}

export class FeedStore {
  private states = new Map<string, FeedState>();
  private timer?: NodeJS.Timeout;

  constructor(private options: FeedStoreOptions) {
    for (const def of FEEDS) {
      const active = options.mode !== "off" && (!options.only || options.only.includes(def.id));
      this.states.set(def.id, { def, entries: 0, state: active ? "idle" : "disabled" });
    }
  }

  start(): void {
    if (this.options.mode === "off") return;
    void this.loadAll();
    if (this.options.mode === "auto") {
      this.timer = setInterval(() => void this.refreshStale(), 30 * 60 * 1000);
      this.timer.unref();
    }
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private cachePath(def: FeedDef, i: number): string {
    return join(this.options.dataDir, "feeds", `${def.id}.${i}.txt`);
  }

  private async readCache(def: FeedDef): Promise<{ texts: string[]; mtime: number } | null> {
    try {
      const texts: string[] = [];
      let mtime = Infinity;
      for (let i = 0; i < def.urls.length; i++) {
        const path = this.cachePath(def, i);
        const info = await stat(path);
        mtime = Math.min(mtime, info.mtimeMs);
        texts.push(await readFile(path, "utf8"));
      }
      return { texts, mtime };
    } catch {
      return null;
    }
  }

  private async loadAll(): Promise<void> {
    await mkdir(join(this.options.dataDir, "feeds"), { recursive: true }).catch(() => undefined);
    const queue = [...this.states.values()].filter((s) => s.state !== "disabled");
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let s = queue.shift(); s; s = queue.shift()) await this.refreshOne(s, false);
      }),
    );
  }

  private async refreshStale(): Promise<void> {
    const limit = this.options.refreshHours * 3600 * 1000;
    for (const s of this.states.values()) {
      if (s.state !== "disabled" && (!s.updatedAt || Date.now() - s.updatedAt > limit)) await this.refreshOne(s, true);
    }
  }

  async refresh(): Promise<void> {
    await mkdir(join(this.options.dataDir, "feeds"), { recursive: true }).catch(() => undefined);
    const queue = [...this.states.values()].filter((s) => s.state !== "disabled");
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let s = queue.shift(); s; s = queue.shift()) await this.refreshOne(s, true);
      }),
    );
  }

  private async refreshOne(s: FeedState, force: boolean): Promise<void> {
    const limit = this.options.refreshHours * 3600 * 1000;
    s.state = "loading";
    try {
      const cached = await this.readCache(s.def);
      const usable = cached && !force && (this.options.mode === "cache" || Date.now() - cached.mtime <= limit);
      if (usable && cached) {
        s.index = buildIndex(s.def, cached.texts);
        s.updatedAt = cached.mtime;
      } else if (this.options.mode === "cache" && !force) {
        s.state = "idle";
        return;
      } else {
        const texts: string[] = [];
        for (let i = 0; i < s.def.urls.length; i++) {
          const body = await fetchText(s.def.urls[i], { timeoutMs: 25000, maxBytes: 80_000_000 });
          texts.push(body);
          await writeFile(this.cachePath(s.def, i), body).catch(() => undefined);
        }
        s.index = buildIndex(s.def, texts);
        s.updatedAt = Date.now();
      }
      s.entries = s.index.size;
      s.state = "ready";
      s.error = undefined;
    } catch (error) {
      s.error = error instanceof Error ? error.message : String(error);
      s.state = s.index ? "ready" : "error";
    }
  }

  check(ip: ParsedIP): { hits: FeedHit[]; cloud?: CloudInfo } {
    const hits: FeedHit[] = [];
    let cloud: CloudInfo | undefined;
    for (const s of this.states.values()) {
      if (!s.index) continue;
      const found = s.index.find(ip);
      if (!found) continue;
      if (s.def.category === "cloud") {
        const [provider, region, service] = (found.meta ?? s.def.provider ?? "").split("|");
        if (!cloud || (region && !cloud.region)) {
          cloud = { provider: provider || s.def.provider || s.def.name, region: region || undefined, service: service || undefined };
        }
      } else {
        hits.push({ id: s.def.id, name: s.def.name, category: s.def.category });
      }
    }
    return { hits, cloud };
  }

  ingest(id: string, texts: string[]): void {
    const s = this.states.get(id);
    if (!s) return;
    s.index = buildIndex(s.def, texts);
    s.entries = s.index.size;
    s.updatedAt = Date.now();
    s.state = "ready";
  }

  status(): FeedStatus[] {
    return [...this.states.values()].map((s) => ({
      id: s.def.id,
      name: s.def.name,
      category: s.def.category,
      url: s.def.urls[0],
      entries: s.entries,
      updatedAt: s.updatedAt ? new Date(s.updatedAt).toISOString() : undefined,
      state: s.state,
      error: s.error,
    }));
  }
}
