import { describe, expect, it } from "vitest";
import {
  bigIntToIPv6,
  cidrContains,
  cidrInfo,
  classifyIP,
  convertIP,
  extractIPs,
  haversineKm,
  isValidHostname,
  listAddresses,
  normalizeIP,
  parseIP,
  rangeToCidrs,
  reversePointer,
  splitCidr,
} from "../src/net";

describe("ip parsing", () => {
  it("parses valid addresses", () => {
    expect(parseIP("8.8.8.8")?.version).toBe(4);
    expect(parseIP("::1")?.version).toBe(6);
    expect(parseIP("2001:db8::1")?.value).toBe(0x20010db8000000000000000000000001n);
    expect(parseIP("::ffff:1.2.3.4")?.value).toBe(0xffff01020304n);
  });

  it("rejects malformed addresses", () => {
    for (const bad of ["256.1.1.1", "01.2.3.4", "1.2.3", "gggg::", "1::2::3", "1.2.3.4.5", "", "::1%eth0"]) {
      expect(parseIP(bad)).toBeNull();
    }
  });

  it("normalises text", () => {
    expect(normalizeIP("[2001:DB8:0:0:0:0:0:1]:443")).toBe("2001:db8::1");
    expect(normalizeIP("1.2.3.4:8080")).toBe("1.2.3.4");
    expect(normalizeIP("::ffff:10.0.0.1")).toBe("10.0.0.1");
  });

  it("compresses the longest zero run", () => {
    expect(bigIntToIPv6(parseIP("1:0:0:2:0:0:0:3")!.value)).toBe("1:0:0:2::3");
    expect(bigIntToIPv6(0n)).toBe("::");
    expect(bigIntToIPv6(1n)).toBe("::1");
  });
});

describe("classification", () => {
  const kind = (ip: string) => classifyIP(parseIP(ip)!);
  it("labels reserved ranges", () => {
    expect(kind("10.1.1.1")).toBe("private");
    expect(kind("100.64.0.1")).toBe("cgnat");
    expect(kind("127.0.0.1")).toBe("loopback");
    expect(kind("169.254.1.1")).toBe("link-local");
    expect(kind("192.0.2.1")).toBe("documentation");
    expect(kind("224.0.0.1")).toBe("multicast");
    expect(kind("8.8.8.8")).toBe("public");
    expect(kind("fe80::1")).toBe("link-local");
    expect(kind("fc00::1")).toBe("unique-local");
    expect(kind("2001:4860:4860::8888")).toBe("public");
  });
});

describe("cidr", () => {
  it("computes ipv4 subnets", () => {
    const info = cidrInfo("192.168.1.10/24")!;
    expect(info.network).toBe("192.168.1.0/24");
    expect(info.broadcast).toBe("192.168.1.255");
    expect(info.firstHost).toBe("192.168.1.1");
    expect(info.lastHost).toBe("192.168.1.254");
    expect(info.usableHosts).toBe("254");
    expect(info.mask).toBe("255.255.255.0");
    expect(info.wildcard).toBe("0.0.0.255");
  });

  it("accepts dotted masks", () => {
    expect(cidrInfo("10.0.0.0 255.255.252.0")?.prefix).toBe(22);
    expect(cidrInfo("10.0.0.0/255.255.255.0")?.prefix).toBe(24);
  });

  it("handles point-to-point and host prefixes", () => {
    expect(cidrInfo("10.0.0.0/31")?.usableHosts).toBe("2");
    expect(cidrInfo("10.0.0.5/32")?.usableHosts).toBe("1");
  });

  it("computes ipv6 subnets", () => {
    const info = cidrInfo("2001:db8::/32")!;
    expect(info.totalAddresses).toBe("79228162514264337593543950336");
    expect(info.kind).toBe("documentation");
  });

  it("contains, splits and summarises", () => {
    expect(cidrContains("10.0.0.0/8", "10.200.1.1")).toBe(true);
    expect(cidrContains("10.0.0.0/8", "11.0.0.1")).toBe(false);
    expect(splitCidr("10.0.0.0/24", 26)).toEqual(["10.0.0.0/26", "10.0.0.64/26", "10.0.0.128/26", "10.0.0.192/26"]);
    expect(rangeToCidrs("10.0.0.0", "10.0.0.255")).toEqual(["10.0.0.0/24"]);
    expect(rangeToCidrs("10.0.0.1", "10.0.0.6")).toEqual(["10.0.0.1/32", "10.0.0.2/31", "10.0.0.4/31", "10.0.0.6/32"]);
    expect(listAddresses("10.0.0.0/30")).toEqual(["10.0.0.0", "10.0.0.1", "10.0.0.2", "10.0.0.3"]);
  });
});

describe("conversion", () => {
  it("builds pointer names and numeric forms", () => {
    expect(reversePointer(parseIP("8.8.4.4")!)).toBe("4.4.8.8.in-addr.arpa");
    expect(reversePointer(parseIP("2001:db8::1")!)).toBe(
      "1.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.0.8.b.d.0.1.0.0.2.ip6.arpa",
    );
    const converted = convertIP("1.2.3.4")!;
    expect(converted.decimal).toBe("16909060");
    expect(converted.hex).toBe("0x01020304");
    expect(converted.ipv4Mapped).toBe("::ffff:1.2.3.4");
  });
});

describe("text helpers", () => {
  it("extracts addresses from free text", () => {
    const text = "Received: from mail.example.org (mail.example.org [203.0.113.5]) by mx.test; 2001:db8::7 and 198.51.100.23";
    expect(extractIPs(text).sort()).toEqual(["198.51.100.23", "2001:db8::7", "203.0.113.5"].sort());
  });

  it("validates hostnames", () => {
    expect(isValidHostname("example.com")).toBe(true);
    expect(isValidHostname("a-b.example.co.uk")).toBe(true);
    expect(isValidHostname("-bad.example.com")).toBe(false);
    expect(isValidHostname("nodots")).toBe(false);
  });

  it("measures distance", () => {
    const km = haversineKm({ latitude: 51.5074, longitude: -0.1278 }, { latitude: 48.8566, longitude: 2.3522 });
    expect(km).toBeGreaterThan(340);
    expect(km).toBeLessThan(348);
  });
});
