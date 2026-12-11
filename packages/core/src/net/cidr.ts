import type { CidrResult, ConvertResult, IPVersion } from "../types";
import {
  addressClass,
  bigIntToIPv4,
  bigIntToIPv6,
  classifyIP,
  expandIPv6,
  formatIP,
  isIPv4Mapped,
  maskFromPrefix,
  parseIP,
  parseIPv4,
  reversePointer,
  toBinary,
  unmapIPv4,
  type ParsedIP,
} from "./ip";

export interface ParsedCidr {
  version: IPVersion;
  address: bigint;
  prefix: number;
  network: bigint;
  last: bigint;
}

function total(version: IPVersion): number {
  return version === 4 ? 32 : 128;
}

function format(version: IPVersion, value: bigint): string {
  return version === 4 ? bigIntToIPv4(value) : bigIntToIPv6(value);
}

function prefixFromMask(mask: string): number | null {
  const value = parseIPv4(mask);
  if (value === null) return null;
  const bits = value.toString(2).padStart(32, "0");
  if (!/^1*0*$/.test(bits)) {
    const inverted = (~value & 0xffffffffn).toString(2).padStart(32, "0");
    if (!/^1*0*$/.test(inverted)) return null;
    return inverted.indexOf("1") === -1 ? 32 : 32 - inverted.replace(/0/g, "").length;
  }
  return bits.indexOf("0") === -1 ? 32 : bits.indexOf("0");
}

export function parseCidr(input: string): ParsedCidr | null {
  const text = input.trim();
  const match = text.match(/^([0-9a-fA-F:.]+)(?:\s*\/\s*(\S+)|\s+(\d{1,3}(?:\.\d{1,3}){3}))?$/);
  if (!match) return null;
  const ip = parseIP(match[1]);
  if (!ip) return null;
  const bitsTotal = total(ip.version);
  let prefix = bitsTotal;
  const spec = match[2] ?? match[3];
  if (spec !== undefined) {
    if (/^\d{1,3}$/.test(spec)) prefix = Number(spec);
    else if (ip.version === 4) {
      const p = prefixFromMask(spec);
      if (p === null) return null;
      prefix = p;
    } else return null;
  }
  if (prefix < 0 || prefix > bitsTotal) return null;
  const mask = maskFromPrefix(prefix, ip.version);
  const max = (1n << BigInt(bitsTotal)) - 1n;
  const network = ip.value & mask;
  const last = network | (~mask & max);
  return { version: ip.version, address: ip.value, prefix, network, last };
}

export function cidrInfo(input: string): CidrResult | null {
  const cidr = parseCidr(input);
  if (!cidr) return null;
  const { version, prefix } = cidr;
  const bits = total(version);
  const size = 1n << BigInt(bits - prefix);
  const mask = maskFromPrefix(prefix, version);
  const max = (1n << BigInt(bits)) - 1n;
  let firstHost = cidr.network;
  let lastHost = cidr.last;
  let usable = size;
  if (version === 4) {
    if (prefix <= 30) {
      firstHost = cidr.network + 1n;
      lastHost = cidr.last - 1n;
      usable = size - 2n;
    } else if (prefix === 32) usable = 1n;
  }
  const addr: ParsedIP = { version, value: cidr.address };
  const binary = (value: bigint) => value.toString(2).padStart(bits, "0");
  const group = (s: string) => (version === 4 ? s.match(/.{8}/g)!.join(".") : s.match(/.{16}/g)!.join(":"));
  return {
    input,
    version,
    address: format(version, cidr.address),
    network: `${format(version, cidr.network)}/${prefix}`,
    prefix,
    mask: version === 4 ? bigIntToIPv4(mask) : undefined,
    wildcard: version === 4 ? bigIntToIPv4(~mask & max) : undefined,
    broadcast: version === 4 ? bigIntToIPv4(cidr.last) : undefined,
    firstHost: format(version, firstHost),
    lastHost: format(version, lastHost),
    totalAddresses: size.toString(),
    usableHosts: usable.toString(),
    class: addressClass(addr),
    kind: classifyIP({ version, value: cidr.network }),
    binary: { address: group(binary(cidr.address)), mask: group(binary(mask)), network: group(binary(cidr.network)) },
    firstAddress: format(version, cidr.network),
    lastAddress: format(version, cidr.last),
  };
}

export function cidrContains(cidr: string, ip: string): boolean {
  const range = parseCidr(cidr);
  const target = parseIP(ip);
  if (!range || !target || range.version !== target.version) return false;
  return target.value >= range.network && target.value <= range.last;
}

export function splitCidr(input: string, newPrefix: number, limit = 256): string[] {
  const cidr = parseCidr(input);
  if (!cidr || newPrefix < cidr.prefix || newPrefix > total(cidr.version)) return [];
  const step = 1n << BigInt(total(cidr.version) - newPrefix);
  const out: string[] = [];
  for (let value = cidr.network; value <= cidr.last && out.length < limit; value += step) {
    out.push(`${format(cidr.version, value)}/${newPrefix}`);
  }
  return out;
}

export function rangeToCidrs(startText: string, endText: string): string[] {
  const start = parseIP(startText);
  const end = parseIP(endText);
  if (!start || !end || start.version !== end.version || start.value > end.value) return [];
  const bits = total(start.version);
  const out: string[] = [];
  let cursor = start.value;
  while (cursor <= end.value) {
    let size = 0;
    while (
      size < bits &&
      (cursor & ((1n << BigInt(size + 1)) - 1n)) === 0n &&
      cursor + (1n << BigInt(size + 1)) - 1n <= end.value
    ) {
      size++;
    }
    out.push(`${format(start.version, cursor)}/${bits - size}`);
    cursor += 1n << BigInt(size);
  }
  return out;
}

export function listAddresses(input: string, limit = 256): string[] {
  const cidr = parseCidr(input);
  if (!cidr) return [];
  const out: string[] = [];
  for (let value = cidr.network; value <= cidr.last && out.length < limit; value++) out.push(format(cidr.version, value));
  return out;
}

export function convertIP(input: string): ConvertResult | null {
  const raw = parseIP(input);
  if (!raw) return null;
  const parsed = raw;
  const v4 = unmapIPv4(parsed);
  const kind = classifyIP(v4);
  const compressed = formatIP(parsed);
  const mapped =
    parsed.version === 4
      ? `::ffff:${bigIntToIPv4(parsed.value)}`
      : isIPv4Mapped(parsed)
        ? `::ffff:${bigIntToIPv4(parsed.value & 0xffffffffn)}`
        : undefined;
  return {
    input,
    version: parsed.version,
    compressed,
    expanded: parsed.version === 4 ? bigIntToIPv4(parsed.value) : expandIPv6(parsed.value),
    decimal: parsed.value.toString(10),
    hex: "0x" + parsed.value.toString(16).padStart(parsed.version === 4 ? 8 : 32, "0"),
    binary: toBinary(parsed),
    octal: parsed.version === 4 ? "0" + parsed.value.toString(8) : undefined,
    ipv4Mapped: mapped,
    ptr: reversePointer(parsed),
    kind,
  };
}
