import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import maxmind, { type Reader, type Response } from "maxmind";
import { cidrInfo } from "./net/cidr";
import { formatIP, type ParsedIP } from "./net/ip";
import { continentOf, countryInfo } from "./countries";
import type { LocationInfo, NetworkInfo } from "./types";

interface CityRecord {
  city?: string;
  country_code?: string;
  latitude?: number;
  longitude?: number;
  postcode?: string;
  state1?: string;
  state2?: string;
  timezone?: string;
}

interface AsnRecord {
  autonomous_system_number?: number;
  autonomous_system_organization?: string;
}

interface CountryRecord {
  country_code?: string;
}

export interface LocalResult {
  location: LocationInfo;
  network: NetworkInfo;
  found: boolean;
}

export interface LocalMeta {
  city?: string;
  asn?: string;
  builtAt?: string;
}

const require = createRequire(import.meta.url);

function dbFile(pkg: string, file: string): string {
  return join(dirname(require.resolve(`${pkg}/package.json`)), file);
}

function read<T>(reader: Reader<Response> | undefined, ip: string): T | null {
  return (reader?.get(ip) ?? null) as unknown as T | null;
}

export class LocalDatabase {
  private city4?: Reader<Response>;
  private city6?: Reader<Response>;
  private asn?: Reader<Response>;
  private country?: Reader<Response>;
  private loading?: Promise<void>;
  private builtAt?: string;

  init(): Promise<void> {
    if (!this.loading) this.loading = this.load();
    return this.loading;
  }

  private async load(): Promise<void> {
    const [city4, city6, asn, country] = await Promise.all([
      maxmind.open(dbFile("@ip-location-db/geolite2-city-mmdb", "geolite2-city-ipv4.mmdb")),
      maxmind.open(dbFile("@ip-location-db/geolite2-city-mmdb", "geolite2-city-ipv6.mmdb")),
      maxmind.open(dbFile("@ip-location-db/asn-mmdb", "asn.mmdb")),
      maxmind.open(dbFile("@ip-location-db/geo-whois-asn-country-mmdb", "geo-whois-asn-country.mmdb")),
    ]);
    this.city4 = city4;
    this.city6 = city6;
    this.asn = asn;
    this.country = country;
    const epoch = Number(asn.metadata.buildEpoch);
    if (Number.isFinite(epoch)) this.builtAt = new Date(epoch > 1e12 ? epoch : epoch * 1000).toISOString();
  }

  meta(): LocalMeta {
    return { city: "GeoLite2 City", asn: "RouteViews ASN", builtAt: this.builtAt };
  }

  lookup(parsed: ParsedIP, lang = "en"): LocalResult {
    const text = formatIP(parsed);
    const cityReader = parsed.version === 4 ? this.city4 : this.city6;
    const city = read<CityRecord>(cityReader, text);
    const [rawAsn, prefix] = this.asn?.getWithPrefixLength(text) ?? [null, 0];
    const asnRecord = rawAsn as unknown as AsnRecord | null;
    const countryRecord = city?.country_code ? null : read<CountryRecord>(this.country, text);
    const countryCode = city?.country_code || countryRecord?.country_code || undefined;

    const location: LocationInfo = { precision: "none" };
    if (countryCode) {
      const info = countryInfo(countryCode, lang);
      const continent = continentOf(countryCode);
      location.countryCode = countryCode;
      location.country = info?.name ?? countryCode;
      location.continentCode = continent.code;
      location.continent = continent.name;
      location.precision = "country";
    }
    if (city) {
      if (typeof city.latitude === "number" && typeof city.longitude === "number") {
        location.latitude = Number(city.latitude.toFixed(4));
        location.longitude = Number(city.longitude.toFixed(4));
      }
      location.city = city.city || undefined;
      location.region = city.state1 || city.state2 || undefined;
      location.postalCode = city.postcode || undefined;
      location.timezone = city.timezone || undefined;
      if (location.city) location.precision = "city";
      else if (location.region) location.precision = "region";
    }

    const network: NetworkInfo = {};
    if (asnRecord?.autonomous_system_number) {
      network.asn = asnRecord.autonomous_system_number;
      network.org = asnRecord.autonomous_system_organization || undefined;
      if (prefix > 0) {
        const route = cidrInfo(`${text}/${prefix}`);
        if (route) network.route = route.network;
      }
    }
    return { location, network, found: Boolean(countryCode || network.asn) };
  }
}
