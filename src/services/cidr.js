function ipv4ToInt(ip) {
  return ip.split(".").reduce((acc, octet) => (acc << 8) + parseInt(octet, 10), 0) >>> 0;
}

function intToIpv4(int) {
  return [24, 16, 8, 0].map(shift => (int >>> shift) & 255).join(".");
}

function isValidIpv4(ip) {
  const parts = ip.split(".");
  if (parts.length !== 4) return false;
  return parts.every(p => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}

function calculateCidrV4(ip, prefix) {
  const ipInt = ipv4ToInt(ip);
  const maskInt = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const networkInt = ipInt & maskInt;
  const broadcastInt = networkInt | (~maskInt >>> 0);
  const totalHosts = Math.pow(2, 32 - prefix);
  const usableHosts = prefix >= 31 ? totalHosts : Math.max(totalHosts - 2, 0);

  return {
    version: 4,
    network: intToIpv4(networkInt),
    broadcast: intToIpv4(broadcastInt),
    netmask: intToIpv4(maskInt),
    wildcardMask: intToIpv4(~maskInt >>> 0),
    firstUsable: prefix >= 31 ? intToIpv4(networkInt) : intToIpv4(networkInt + 1),
    lastUsable: prefix >= 31 ? intToIpv4(broadcastInt) : intToIpv4(broadcastInt - 1),
    totalHosts,
    usableHosts,
    prefix
  };
}

function calculateCidrV6(ip, prefix) {
  const totalAddresses = (2n ** BigInt(128 - prefix)).toString();
  return {
    version: 6,
    network: ip,
    prefix,
    totalAddresses,
    note: "IPv6 has no broadcast address; all addresses in the block are usable except the subnet-router anycast address."
  };
}

function calculateCidr(input) {
  const raw = String(input || "").trim();
  const slashIndex = raw.lastIndexOf("/");
  if (slashIndex === -1) {
    throw new Error("Expected CIDR notation, e.g. 192.168.1.0/24 or 2001:db8::/32");
  }

  const address = raw.slice(0, slashIndex);
  const prefix = parseInt(raw.slice(slashIndex + 1), 10);

  if (isValidIpv4(address)) {
    if (Number.isNaN(prefix) || prefix < 0 || prefix > 32) {
      throw new Error("IPv4 prefix must be between 0 and 32");
    }
    return { input: raw, ...calculateCidrV4(address, prefix) };
  }

  const net = require("net");
  if (net.isIPv6(address)) {
    if (Number.isNaN(prefix) || prefix < 0 || prefix > 128) {
      throw new Error("IPv6 prefix must be between 0 and 128");
    }
    return { input: raw, ...calculateCidrV6(address, prefix) };
  }

  throw new Error(`"${address}" is not a valid IPv4 or IPv6 address`);
}

module.exports = { calculateCidr };
