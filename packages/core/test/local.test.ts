import { beforeAll, describe, expect, it } from "vitest";
import { LocalDatabase } from "../src/local";
import { parseIP } from "../src/net";

const db = new LocalDatabase();

beforeAll(async () => {
  await db.init();
});

const look = (ip: string) => db.lookup(parseIP(ip)!, "en");

describe("offline database", () => {
  it("resolves a well-known anycast address", () => {
    const result = look("8.8.8.8");
    expect(result.location.countryCode).toBe("US");
    expect(result.network.asn).toBe(15169);
    expect(result.network.org).toMatch(/Google/);
    expect(result.network.route).toMatch(/^8\.8\.\d+\.\d+\/\d+$/);
  });

  it("falls back to the registry country when the city database has no entry", () => {
    const result = look("1.1.1.1");
    expect(result.location.countryCode).toBe("AU");
    expect(result.location.precision).toBe("country");
    expect(result.network.asn).toBe(13335);
  });

  it("returns city precision and timezone for regional addresses", () => {
    const result = look("114.130.0.1");
    expect(result.location.countryCode).toBe("BD");
    expect(result.location.timezone).toBe("Asia/Dhaka");
    expect(result.location.latitude).toBeCloseTo(23.7, 0);
  });

  it("resolves ipv6", () => {
    const result = look("2a00:1450:4001:81b::200e");
    expect(result.location.countryCode).toBe("DE");
    expect(result.location.city).toBe("Frankfurt am Main");
    expect(result.network.asn).toBe(15169);
  });

  it("localises country names", () => {
    const result = db.lookup(parseIP("114.130.0.1")!, "bn");
    expect(result.location.country).toBe("বাংলাদেশ");
  });
});
