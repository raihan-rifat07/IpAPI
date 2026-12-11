import type { NetworkType } from "../types";

export interface NetworkClass {
  type: NetworkType;
  hosting: boolean;
  cdn: boolean;
  cloudProvider?: string;
  vpnProvider?: string;
  mobile: boolean;
}

const CLOUD_ASNS: Record<number, string> = {
  15169: "Google",
  396982: "Google Cloud",
  19527: "Google",
  16509: "Amazon AWS",
  14618: "Amazon AWS",
  8075: "Microsoft",
  8068: "Microsoft",
  14061: "DigitalOcean",
  63949: "Akamai Connected Cloud",
  20473: "Vultr",
  24940: "Hetzner",
  16276: "OVHcloud",
  45102: "Alibaba Cloud",
  132203: "Tencent Cloud",
  31898: "Oracle Cloud",
  12876: "Scaleway",
  51167: "Contabo",
  60068: "Datacamp",
  9009: "M247",
  202425: "IP Volume",
  36352: "ColoCrossing",
  62240: "Clouvider",
  30633: "Leaseweb",
  60781: "Leaseweb",
  54825: "Equinix Metal",
  398101: "GoDaddy",
};

const CDN_ASNS: Record<number, string> = {
  13335: "Cloudflare",
  209242: "Cloudflare",
  54113: "Fastly",
  20940: "Akamai",
  16625: "Akamai",
  32787: "Akamai",
  13414: "Twitter",
  2635: "Automattic",
  22822: "Limelight",
  15133: "Edgecast",
  60626: "Gcore",
};

const HOSTING_RE =
  /\b(hosting|cloud|data ?cent(?:er|re)s?|servers?|vps|colo(?:cation)?|dedicated|server ?farm|digitalocean|linode|vultr|choopa|ovh|hetzner|contabo|leaseweb|scaleway|upcloud|kamatera|rackspace|equinix|packet host|amazon|aws|google cloud|microsoft azure|alibaba|tencent|oracle cloud|ionos|hostinger|namecheap|godaddy|dreamhost|bluehost|siteground|liquid web|psychz|quadranet|colocrossing|m247|datacamp|clouvider|zenlayer|frantech|buyvm|path\.net|sharktech|serverius|hostwinds|interserver)\b/i;

const CDN_RE = /\b(cloudflare|akamai|fastly|cdn|edgecast|limelight|stackpath|bunny|keycdn|imperva|incapsula|sucuri|gcore)\b/i;

const VPN_RE =
  /\b(nord ?(?:vpn|security)|express ?vpn|surfshark|proton ?(?:ag|vpn)|mullvad|private internet access|windscribe|cyber ?ghost|ip ?vanish|tunnel ?bear|hide\.?me|pure ?vpn|hide ?my ?ass|vypr ?vpn|torguard|perfect privacy|air ?vpn|ivacy|zen ?mate|hotspot shield|anchorfree|astrill|private ?vpn|kape|packetstream|bright data|luminati|oxylabs|smartproxy|iproyal)\b/i;

const MOBILE_RE = /\b(mobile|wireless|cellular|lte|gsm|3gpp|telefonica moviles|vodafone|t-mobile|verizon wireless|airtel|grameenphone|robi axiata|banglalink|jio|orange|telenor|ooredoo|mtn)\b/i;

const EDU_RE = /\b(university|universit[aä]t|universidad|college|school|institute of|academic|research network|educational|education)\b/i;

const GOV_RE = /\b(government|ministry|department of|federal|municipal|parliament|army|navy|air force|public administration)\b/i;

const ISP_RE = /\b(telecom|telekom|telecommunications|broadband|communications|cable|internet|network|networks|isp|fiber|fibre|net)\b/i;

export function classifyNetwork(asn: number | undefined, org: string | undefined): NetworkClass {
  const name = org ?? "";
  const cloud = asn !== undefined ? CLOUD_ASNS[asn] : undefined;
  const cdnName = asn !== undefined ? CDN_ASNS[asn] : undefined;
  const vpn = name.match(VPN_RE)?.[0];
  const mobile = MOBILE_RE.test(name);
  const cdn = Boolean(cdnName) || CDN_RE.test(name);
  const hosting = Boolean(cloud) || cdn || HOSTING_RE.test(name);
  let type: NetworkType = "unknown";
  if (cdn) type = "cdn";
  else if (hosting) type = "hosting";
  else if (GOV_RE.test(name)) type = "government";
  else if (EDU_RE.test(name)) type = "education";
  else if (mobile) type = "mobile";
  else if (ISP_RE.test(name)) type = "isp";
  else if (name) type = "business";
  return {
    type,
    hosting,
    cdn,
    cloudProvider: cloud ?? cdnName,
    vpnProvider: vpn ? vpn.replace(/\s+/g, " ") : undefined,
    mobile,
  };
}
