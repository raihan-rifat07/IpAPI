import { fetchJson } from "../http";
import type { LocationInfo, NetworkInfo, NetworkType, SecurityFlags } from "../types";

export interface Keys {
  ipinfo?: string;
  ipapiIs?: string;
  abuseipdb?: string;
  virustotal?: string;
}

export interface ProviderData {
  location?: Partial<LocationInfo>;
  network?: Partial<NetworkInfo>;
  flags?: Partial<SecurityFlags>;
}

export interface ProviderContext {
  signal: AbortSignal;
  lang: string;
  keys: Keys;
  timeoutMs: number;
}

export interface RemoteProvider {
  id: string;
  name: string;
  free: string;
  keyed: boolean;
  supportsV6: boolean;
  hasKey(keys: Keys): boolean;
  fetch(ip: string, ctx: ProviderContext): Promise<ProviderData>;
}

type Json = Record<string, any>;

const num = (value: unknown): number | undefined => {
  if (value === null || value === undefined || value === "") return undefined;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : undefined;
};

const str = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined;
  const s = String(value).trim();
  return s ? s : undefined;
};

const parseAsn = (value: unknown): number | undefined => {
  const match = String(value ?? "").match(/(?:AS)?(\d{1,10})/i);
  return match ? Number(match[1]) : undefined;
};

const splitAsOrg = (value: unknown): { asn?: number; org?: string } => {
  const text = str(value);
  if (!text) return {};
  const match = text.match(/^AS(\d+)\s*(.*)$/i);
  return match ? { asn: Number(match[1]), org: match[2] || undefined } : { org: text };
};

const parseUtcOffset = (value: unknown): number | undefined => {
  const match = String(value ?? "").match(/^([+-])(\d{2}):?(\d{2})$/);
  return match ? (match[1] === "-" ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : undefined;
};

const mapNetworkType = (value: unknown): NetworkType | undefined => {
  const t = String(value ?? "").toLowerCase();
  if (!t) return undefined;
  if (t.includes("hosting") || t.includes("datacenter")) return "hosting";
  if (t === "isp") return "isp";
  if (t.includes("business")) return "business";
  if (t.includes("education")) return "education";
  if (t.includes("government")) return "government";
  if (t.includes("mobile")) return "mobile";
  if (t.includes("cdn")) return "cdn";
  return "unknown";
};

const LANGS: Record<string, string> = { ru: "ru-RU", es: "es-ES", pt: "pt-BR", zh: "zh-CN", de: "de", fr: "fr", ja: "ja", en: "en" };
const IPAPI_LANGS: Record<string, string> = { ru: "ru", es: "es", pt: "pt-BR", zh: "zh-CN", de: "de", fr: "fr", ja: "ja", en: "en" };

const ipwho: RemoteProvider = {
  id: "ipwho.is",
  name: "ipwho.is",
  free: "unlimited, fair use",
  keyed: false,
  supportsV6: true,
  hasKey: () => true,
  async fetch(ip, ctx) {
    const lang = LANGS[ctx.lang.slice(0, 2)] ?? "en";
    const d = await fetchJson<Json>(`https://ipwho.is/${encodeURIComponent(ip)}?lang=${lang}`, ctx);
    if (d.success === false) throw new Error(str(d.message) ?? "lookup failed");
    return {
      location: {
        continent: str(d.continent),
        continentCode: str(d.continent_code),
        country: str(d.country),
        countryCode: str(d.country_code),
        region: str(d.region),
        city: str(d.city),
        postalCode: str(d.postal),
        latitude: num(d.latitude),
        longitude: num(d.longitude),
        timezone: str(d.timezone?.id),
        utcOffsetMinutes: d.timezone?.offset !== undefined ? Math.round(Number(d.timezone.offset) / 60) : undefined,
      },
      network: {
        asn: num(d.connection?.asn),
        org: str(d.connection?.org),
        isp: str(d.connection?.isp),
        domain: str(d.connection?.domain),
      },
    };
  },
};

const ipApiCom: RemoteProvider = {
  id: "ip-api",
  name: "ip-api.com",
  free: "45 requests/min, http only",
  keyed: false,
  supportsV6: true,
  hasKey: () => true,
  async fetch(ip, ctx) {
    const lang = IPAPI_LANGS[ctx.lang.slice(0, 2)] ?? "en";
    const fields =
      "status,message,continent,continentCode,country,countryCode,region,regionName,city,zip,lat,lon,timezone,offset,isp,org,as,asname,reverse,mobile,proxy,hosting,query";
    const d = await fetchJson<Json>(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=${fields}&lang=${lang}`, ctx);
    if (d.status !== "success") throw new Error(str(d.message) ?? "lookup failed");
    const as = splitAsOrg(d.as);
    return {
      location: {
        continent: str(d.continent),
        continentCode: str(d.continentCode),
        country: str(d.country),
        countryCode: str(d.countryCode),
        region: str(d.regionName),
        city: str(d.city),
        postalCode: str(d.zip),
        latitude: num(d.lat),
        longitude: num(d.lon),
        timezone: str(d.timezone),
        utcOffsetMinutes: d.offset !== undefined ? Math.round(Number(d.offset) / 60) : undefined,
      },
      network: { asn: as.asn, org: str(d.asname) ? (as.org ?? str(d.org)) : str(d.org), isp: str(d.isp), hostname: str(d.reverse) },
      flags: { mobile: Boolean(d.mobile), proxy: Boolean(d.proxy), hosting: Boolean(d.hosting) },
    };
  },
};

const ipapiIs: RemoteProvider = {
  id: "ipapi.is",
  name: "ipapi.is",
  free: "1,000/day, key optional",
  keyed: false,
  supportsV6: true,
  hasKey: () => true,
  async fetch(ip, ctx) {
    const key = ctx.keys.ipapiIs ? `&key=${encodeURIComponent(ctx.keys.ipapiIs)}` : "";
    const d = await fetchJson<Json>(`https://api.ipapi.is/?q=${encodeURIComponent(ip)}${key}`, ctx);
    if (d.error) throw new Error(str(d.error) ?? "lookup failed");
    const loc = d.location ?? {};
    return {
      location: {
        continent: str(loc.continent),
        country: str(loc.country),
        countryCode: str(loc.country_code),
        region: str(loc.state),
        city: str(loc.city),
        postalCode: str(loc.zip),
        latitude: num(loc.latitude),
        longitude: num(loc.longitude),
        timezone: str(loc.timezone),
      },
      network: {
        asn: num(d.asn?.asn),
        org: str(d.asn?.org) ?? str(d.company?.name),
        isp: str(d.company?.name),
        domain: str(d.company?.domain) ?? str(d.asn?.domain),
        route: str(d.asn?.route),
        rir: str(d.rir),
        type: mapNetworkType(d.company?.type ?? d.asn?.type),
        abuse: d.abuse ? { name: str(d.abuse.name), email: str(d.abuse.email), phone: str(d.abuse.phone) } : undefined,
      },
      flags: {
        vpn: Boolean(d.is_vpn),
        proxy: Boolean(d.is_proxy),
        tor: Boolean(d.is_tor),
        hosting: Boolean(d.is_datacenter),
        abuser: Boolean(d.is_abuser),
        crawler: Boolean(d.is_crawler),
        mobile: Boolean(d.is_mobile),
        provider: str(d.vpn?.service),
      },
    };
  },
};

const ipapiCo: RemoteProvider = {
  id: "ipapi.co",
  name: "ipapi.co",
  free: "1,000/day",
  keyed: false,
  supportsV6: true,
  hasKey: () => true,
  async fetch(ip, ctx) {
    const d = await fetchJson<Json>(`https://ipapi.co/${encodeURIComponent(ip)}/json/`, ctx);
    if (d.error) throw new Error(str(d.reason) ?? str(d.message) ?? "lookup failed");
    return {
      location: {
        continentCode: str(d.continent_code),
        country: str(d.country_name),
        countryCode: str(d.country_code),
        region: str(d.region),
        city: str(d.city),
        postalCode: str(d.postal),
        latitude: num(d.latitude),
        longitude: num(d.longitude),
        timezone: str(d.timezone),
        utcOffsetMinutes: parseUtcOffset(d.utc_offset),
      },
      network: { asn: parseAsn(d.asn), org: str(d.org) },
    };
  },
};

const freeIpApi: RemoteProvider = {
  id: "freeipapi",
  name: "freeipapi.com",
  free: "60 requests/min",
  keyed: false,
  supportsV6: true,
  hasKey: () => true,
  async fetch(ip, ctx) {
    const d = await fetchJson<Json>(`https://freeipapi.com/api/json/${encodeURIComponent(ip)}`, ctx);
    if (!d || (!d.countryCode && !d.cityName)) throw new Error("no data");
    const zone = Array.isArray(d.timeZones) ? d.timeZones[0] : typeof d.timeZone === "string" && d.timeZone.includes("/") ? d.timeZone : undefined;
    return {
      location: {
        continent: str(d.continent),
        continentCode: str(d.continentCode),
        country: str(d.countryName),
        countryCode: str(d.countryCode),
        region: str(d.regionName),
        city: str(d.cityName),
        postalCode: str(d.zipCode),
        latitude: num(d.latitude),
        longitude: num(d.longitude),
        timezone: str(zone),
      },
      network: { asn: num(d.asn), org: str(d.asnOrganization) },
      flags: { proxy: typeof d.isProxy === "boolean" ? d.isProxy : undefined },
    };
  },
};

const geoJs: RemoteProvider = {
  id: "geojs",
  name: "geojs.io",
  free: "unlimited, fair use",
  keyed: false,
  supportsV6: true,
  hasKey: () => true,
  async fetch(ip, ctx) {
    const d = await fetchJson<Json>(`https://get.geojs.io/v1/ip/geo/${encodeURIComponent(ip)}.json`, ctx);
    if (!d.country_code) throw new Error("no data");
    return {
      location: {
        continentCode: str(d.continent_code),
        country: str(d.country),
        countryCode: str(d.country_code),
        region: str(d.region),
        city: str(d.city),
        latitude: num(d.latitude),
        longitude: num(d.longitude),
        timezone: str(d.timezone),
      },
      network: { asn: num(d.asn), org: str(d.organization_name) },
    };
  },
};

const ipinfo: RemoteProvider = {
  id: "ipinfo",
  name: "ipinfo.io",
  free: "50k/month with token",
  keyed: true,
  supportsV6: true,
  hasKey: (keys) => Boolean(keys.ipinfo),
  async fetch(ip, ctx) {
    const token = ctx.keys.ipinfo ? `?token=${encodeURIComponent(ctx.keys.ipinfo)}` : "";
    const d = await fetchJson<Json>(`https://ipinfo.io/${encodeURIComponent(ip)}/json${token}`, ctx);
    if (d.bogon) throw new Error("bogon address");
    if (d.error) throw new Error(str(d.error.message) ?? str(d.error) ?? "lookup failed");
    const [lat, lon] = String(d.loc ?? "").split(",");
    const as = splitAsOrg(d.org);
    return {
      location: {
        countryCode: str(d.country),
        region: str(d.region),
        city: str(d.city),
        postalCode: str(d.postal),
        latitude: num(lat),
        longitude: num(lon),
        timezone: str(d.timezone),
      },
      network: { asn: as.asn, org: as.org, hostname: str(d.hostname) },
    };
  },
};

export const REMOTE_PROVIDERS: RemoteProvider[] = [ipapiIs, ipwho, ipApiCom, geoJs, freeIpApi, ipapiCo, ipinfo];

export function findProvider(id: string): RemoteProvider | undefined {
  return REMOTE_PROVIDERS.find((p) => p.id === id);
}
