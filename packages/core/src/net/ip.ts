import type { AddressKind, IPVersion } from "../types";

export interface ParsedIP {
  version: IPVersion;
  value: bigint;
}

const V4_MAX = 0xffffffffn;
const V6_MAX = (1n << 128n) - 1n;

export function parseIPv4(input: string): bigint | null {
  const parts = input.split(".");
  if (parts.length !== 4) return null;
  let value = 0n;
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    value = (value << 8n) | BigInt(n);
  }
  return value;
}

export function parseIPv6(input: string): bigint | null {
  let text = input;
  if (text.includes("%")) return null;
  if (!/^[0-9a-fA-F:.]+$/.test(text) || !text.includes(":")) return null;
  let tail: bigint[] = [];
  const lastColon = text.lastIndexOf(":");
  const maybeV4 = text.slice(lastColon + 1);
  if (maybeV4.includes(".")) {
    const v4 = parseIPv4(maybeV4);
    if (v4 === null) return null;
    tail = [(v4 >> 16n) & 0xffffn, v4 & 0xffffn];
    text = text.slice(0, lastColon + 1) + "0:0";
  }
  const doubleIdx = text.indexOf("::");
  if (doubleIdx !== text.lastIndexOf("::")) return null;
  let groups: string[];
  if (doubleIdx >= 0) {
    const head = text.slice(0, doubleIdx);
    const rest = text.slice(doubleIdx + 2);
    const headParts = head ? head.split(":") : [];
    const restParts = rest ? rest.split(":") : [];
    const missing = 8 - headParts.length - restParts.length;
    if (missing < 1) return null;
    groups = [...headParts, ...Array(missing).fill("0"), ...restParts];
  } else {
    groups = text.split(":");
  }
  if (groups.length !== 8) return null;
  let value = 0n;
  for (let i = 0; i < 8; i++) {
    const g = groups[i];
    if (!/^[0-9a-fA-F]{1,4}$/.test(g)) return null;
    value = (value << 16n) | BigInt(parseInt(g, 16));
  }
  if (tail.length) {
    value = (value & ~0xffffffffn) | (tail[0] << 16n) | tail[1];
  }
  return value;
}

export function parseIP(input: string): ParsedIP | null {
  const text = input.trim();
  const v4 = parseIPv4(text);
  if (v4 !== null) return { version: 4, value: v4 };
  const v6 = parseIPv6(text);
  if (v6 !== null) return { version: 6, value: v6 };
  return null;
}

export function isIP(input: string): boolean {
  return parseIP(input) !== null;
}

export function bigIntToIPv4(value: bigint): string {
  return [24n, 16n, 8n, 0n].map((s) => Number((value >> s) & 0xffn)).join(".");
}

export function expandIPv6(value: bigint): string {
  const groups: string[] = [];
  for (let i = 7; i >= 0; i--) groups.push(((value >> BigInt(i * 16)) & 0xffffn).toString(16).padStart(4, "0"));
  return groups.join(":");
}

export function bigIntToIPv6(value: bigint): string {
  const groups: number[] = [];
  for (let i = 7; i >= 0; i--) groups.push(Number((value >> BigInt(i * 16)) & 0xffffn));
  let bestStart = -1;
  let bestLen = 0;
  for (let i = 0; i < 8; ) {
    if (groups[i] === 0) {
      let j = i;
      while (j < 8 && groups[j] === 0) j++;
      if (j - i > bestLen) {
        bestStart = i;
        bestLen = j - i;
      }
      i = j;
    } else i++;
  }
  if (bestLen < 2) return groups.map((g) => g.toString(16)).join(":");
  const head = groups.slice(0, bestStart).map((g) => g.toString(16)).join(":");
  const tailGroups = groups.slice(bestStart + bestLen).map((g) => g.toString(16)).join(":");
  return `${head}::${tailGroups}`;
}

export function formatIP(parsed: ParsedIP): string {
  return parsed.version === 4 ? bigIntToIPv4(parsed.value) : bigIntToIPv6(parsed.value);
}

export function isIPv4Mapped(parsed: ParsedIP): boolean {
  return parsed.version === 6 && parsed.value >> 32n === 0xffffn;
}

export function unmapIPv4(parsed: ParsedIP): ParsedIP {
  return isIPv4Mapped(parsed) ? { version: 4, value: parsed.value & V4_MAX } : parsed;
}

export function normalizeIP(input: string): string | null {
  const parsed = parseIP(stripPort(input));
  if (!parsed) return null;
  return formatIP(unmapIPv4(parsed));
}

export function stripPort(input: string): string {
  const text = input.trim();
  const bracket = text.match(/^\[([0-9a-fA-F:.]+)\](?::\d+)?$/);
  if (bracket) return bracket[1];
  const v4port = text.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
  if (v4port) return v4port[1];
  return text;
}

interface Range {
  base: bigint;
  bits: number;
  kind: AddressKind;
}

function r4(cidr: string, kind: AddressKind): Range {
  const [ip, bits] = cidr.split("/");
  return { base: parseIPv4(ip)!, bits: Number(bits), kind };
}

function r6(cidr: string, kind: AddressKind): Range {
  const [ip, bits] = cidr.split("/");
  return { base: parseIPv6(ip)!, bits: Number(bits), kind };
}

const V4_RANGES: Range[] = [
  r4("0.0.0.0/32", "unspecified"),
  r4("0.0.0.0/8", "reserved"),
  r4("10.0.0.0/8", "private"),
  r4("100.64.0.0/10", "cgnat"),
  r4("127.0.0.0/8", "loopback"),
  r4("169.254.0.0/16", "link-local"),
  r4("172.16.0.0/12", "private"),
  r4("192.0.0.0/24", "reserved"),
  r4("192.0.2.0/24", "documentation"),
  r4("192.88.99.0/24", "reserved"),
  r4("192.168.0.0/16", "private"),
  r4("198.18.0.0/15", "benchmark"),
  r4("198.51.100.0/24", "documentation"),
  r4("203.0.113.0/24", "documentation"),
  r4("224.0.0.0/4", "multicast"),
  r4("255.255.255.255/32", "broadcast"),
  r4("240.0.0.0/4", "reserved"),
];

const V6_RANGES: Range[] = [
  r6("::/128", "unspecified"),
  r6("::1/128", "loopback"),
  r6("::ffff:0:0/96", "ipv4-mapped"),
  r6("64:ff9b::/96", "translation"),
  r6("100::/64", "reserved"),
  r6("2001:2::/48", "benchmark"),
  r6("2001:db8::/32", "documentation"),
  r6("fc00::/7", "unique-local"),
  r6("fe80::/10", "link-local"),
  r6("ff00::/8", "multicast"),
];

function inRange(value: bigint, range: Range, total: 32 | 128): boolean {
  const shift = BigInt(total - range.bits);
  return value >> shift === range.base >> shift;
}

export function classifyIP(parsed: ParsedIP): AddressKind {
  if (parsed.version === 4) {
    for (const range of V4_RANGES) if (inRange(parsed.value, range, 32)) return range.kind;
    return "public";
  }
  for (const range of V6_RANGES) if (inRange(parsed.value, range, 128)) return range.kind;
  if (parsed.value >> 125n === 1n) return "public";
  return "reserved";
}

export function isPublic(parsed: ParsedIP): boolean {
  return classifyIP(unmapIPv4(parsed)) === "public";
}

export function isPublicIP(input: string): boolean {
  const parsed = parseIP(stripPort(input));
  return parsed ? isPublic(parsed) : false;
}

export function reversePointer(parsed: ParsedIP): string {
  if (parsed.version === 4) {
    return bigIntToIPv4(parsed.value).split(".").reverse().join(".") + ".in-addr.arpa";
  }
  return expandIPv6(parsed.value).replace(/:/g, "").split("").reverse().join(".") + ".ip6.arpa";
}

export function reverseLabels(parsed: ParsedIP): string {
  return reversePointer(parsed).replace(/\.(in-addr|ip6)\.arpa$/, "");
}

export function toBinary(parsed: ParsedIP): string {
  const bits = parsed.version === 4 ? 32 : 128;
  return parsed.value.toString(2).padStart(bits, "0");
}

export function maskFromPrefix(prefix: number, version: IPVersion): bigint {
  const total = version === 4 ? 32 : 128;
  if (prefix <= 0) return 0n;
  const max = version === 4 ? V4_MAX : V6_MAX;
  return (max << BigInt(total - prefix)) & max;
}

export function addressClass(parsed: ParsedIP): string | undefined {
  if (parsed.version !== 4) return undefined;
  const first = Number(parsed.value >> 24n);
  if (first < 128) return "A";
  if (first < 192) return "B";
  if (first < 224) return "C";
  if (first < 240) return "D";
  return "E";
}

export function isValidHostname(input: string): boolean {
  const host = input.endsWith(".") ? input.slice(0, -1) : input;
  if (host.length < 1 || host.length > 253) return false;
  const labels = host.split(".");
  if (labels.length < 2 && host !== "localhost") return false;
  return labels.every((label) => /^[a-zA-Z0-9_]([a-zA-Z0-9_-]{0,61}[a-zA-Z0-9_])?$/.test(label));
}

export function extractHostname(input: string): string | null {
  let text = input.trim();
  if (!text) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    try {
      text = new URL(text).hostname;
    } catch {
      return null;
    }
  } else {
    text = text.split(/[/?#]/)[0];
    const at = text.lastIndexOf("@");
    if (at >= 0) text = text.slice(at + 1);
    text = text.replace(/:\d+$/, "");
  }
  text = text.replace(/^\[|\]$/g, "").toLowerCase();
  return text || null;
}

const IPV4_IN_TEXT = /(?<![\w.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\w.])/g;
const IPV6_IN_TEXT = /(?<![\w:])(?:[0-9a-fA-F]{0,4}:){2,7}[0-9a-fA-F]{0,4}(?![\w:])/g;

export function extractIPs(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(IPV4_IN_TEXT)) {
    const ip = normalizeIP(match[0]);
    if (ip) found.add(ip);
  }
  for (const match of text.matchAll(IPV6_IN_TEXT)) {
    const parsed = parseIPv6(match[0]);
    if (parsed !== null) found.add(formatIP(unmapIPv4({ version: 6, value: parsed })));
  }
  return [...found];
}

export function ipToNumber(parsed: ParsedIP): bigint {
  return parsed.value;
}

export function compareIP(a: ParsedIP, b: ParsedIP): number {
  if (a.version !== b.version) return a.version - b.version;
  return a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
}
