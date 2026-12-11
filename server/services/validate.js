const net = require("net");

function classifyIpv4(ip) {
  const parts = ip.split(".").map(Number);
  const [a, b] = parts;
  if (a === 127) return "loopback";
  if (a === 10) return "private";
  if (a === 172 && b >= 16 && b <= 31) return "private";
  if (a === 192 && b === 168) return "private";
  if (a === 169 && b === 254) return "link-local";
  if (a >= 224 && a <= 239) return "multicast";
  if (a === 100 && b >= 64 && b <= 127) return "carrier-grade-nat";
  if (a === 0) return "unspecified";
  return "public";
}

function classifyIpv6(ip) {
  const lower = ip.toLowerCase();
  if (lower === "::1") return "loopback";
  if (lower === "::") return "unspecified";
  if (lower.startsWith("fe80:")) return "link-local";
  if (lower.startsWith("fc") || lower.startsWith("fd")) return "unique-local";
  if (lower.startsWith("ff")) return "multicast";
  if (lower.startsWith("::ffff:")) return classifyIpv4(lower.slice(7));
  return "public";
}

function classifyIp(input) {
  const ip = String(input || "").trim();
  const version = net.isIP(ip);

  if (version === 0) {
    return { valid: false, version: null, type: null, isPrivate: false };
  }

  const type = version === 4 ? classifyIpv4(ip) : classifyIpv6(ip);
  return { valid: true, version, type, isPrivate: type !== "public" };
}

module.exports = { classifyIp };
