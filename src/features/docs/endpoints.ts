export interface EndpointParam {
  name: string;
  where: string;
  required: boolean;
  description: string;
}

export interface EndpointDoc {
  method: "GET";
  path: string;
  summary: string;
  params: EndpointParam[];
  exampleRequest: string;
  exampleResponse: string;
  notes?: string;
}

export const ENDPOINTS: EndpointDoc[] = [
  {
    method: "GET",
    path: "/api/lookup/:ip",
    summary:
      "Full lookup for one public IPv4 or IPv6 address: geolocation, ISP and ASN, reverse DNS, local time, country metadata, and a heuristic risk score.",
    params: [
      { name: "ip", where: "path", required: true, description: "Public IP address, e.g. 8.8.8.8" },
      {
        name: "refLat",
        where: "query",
        required: false,
        description: "Reference latitude; with refLon, adds distanceFromReferenceKm",
      },
      {
        name: "refLon",
        where: "query",
        required: false,
        description: "Reference longitude; with refLat, adds distanceFromReferenceKm",
      },
    ],
    exampleRequest: "curl https://your-deployment.example/api/lookup/8.8.8.8",
    exampleResponse: `{
  "status": true,
  "ip": "8.8.8.8",
  "country": "United States",
  "countryCode": "US",
  "region": "Virginia",
  "city": "Ashburn",
  "lat": 39.03,
  "lon": -77.5,
  "timezone": "America/New_York",
  "localTime": "Friday, December 11, 2026 at 7:15:44 AM EST",
  "isp": "Google LLC",
  "org": "Google Public DNS",
  "asn": "AS15169 Google LLC",
  "asnName": "GOOGLE",
  "mobile": false,
  "proxy": true,
  "hosting": true,
  "reverseHost": "dns.google",
  "countryMeta": {
    "name": "United States",
    "callingCode": "+1",
    "currency": "USD",
    "languages": ["English"]
  },
  "risk": {
    "score": 70,
    "level": "high",
    "reasons": ["proxy or VPN detected", "datacenter or hosting IP"]
  },
  "provider": "ip-api.com",
  "cached": false,
  "classification": { "valid": true, "version": 4, "type": "public", "isPrivate": false }
}`,
    notes:
      "Invalid input returns 400. Private, loopback, and other non-routable addresses return 400 with a classification object. Results are cached for 300 seconds by default.",
  },
  {
    method: "GET",
    path: "/api/lookup/self",
    summary:
      "Looks up the caller's own public IP, taken from the request connection, with the same enrichment as /api/lookup/:ip.",
    params: [],
    exampleRequest: "curl https://your-deployment.example/api/lookup/self",
    exampleResponse: `{
  "status": true,
  "ip": "203.0.113.10",
  "country": "Bangladesh",
  "city": "Dhaka",
  "isp": "Example ISP",
  "classification": { "valid": true, "version": 4, "type": "public", "isPrivate": false }
}`,
    notes:
      "If the request reaches the server through a private or internal hop, the response carries the observed address, its classification, and a message instead of geolocation data.",
  },
  {
    method: "GET",
    path: "/api/batch",
    summary: "Resolves several IPs in parallel and returns one result entry per address, in request order.",
    params: [
      {
        name: "ips",
        where: "query",
        required: true,
        description: "Comma-separated IP addresses, max 20 per request (MAX_BATCH_SIZE)",
      },
    ],
    exampleRequest: "curl \"https://your-deployment.example/api/batch?ips=8.8.8.8,1.1.1.1\"",
    exampleResponse: `{
  "status": true,
  "count": 2,
  "results": [
    { "ip": "8.8.8.8", "status": true, "country": "United States", "city": "Ashburn" },
    { "ip": "10.0.0.1", "status": false, "error": "private address" }
  ]
}`,
    notes: "Rate limited more strictly than single lookups: 30 requests per minute per IP by default.",
  },
  {
    method: "GET",
    path: "/api/cidr",
    summary:
      "Subnet calculator. IPv4 returns network, broadcast, netmask, wildcard mask, usable range, and host counts. IPv6 returns prefix size and total address count.",
    params: [
      {
        name: "input",
        where: "query",
        required: true,
        description: "CIDR notation, e.g. 192.168.1.0/24 or 2001:db8::/32",
      },
    ],
    exampleRequest: "curl \"https://your-deployment.example/api/cidr?input=192.168.1.0/24\"",
    exampleResponse: `{
  "status": true,
  "input": "192.168.1.0/24",
  "version": 4,
  "network": "192.168.1.0",
  "broadcast": "192.168.1.255",
  "netmask": "255.255.255.0",
  "wildcardMask": "0.0.0.255",
  "firstUsable": "192.168.1.1",
  "lastUsable": "192.168.1.254",
  "totalHosts": 256,
  "usableHosts": 254,
  "prefix": 24
}`,
  },
  {
    method: "GET",
    path: "/api/stream/:ip",
    summary:
      "The same lookup as /api/lookup/:ip, streamed as Server-Sent Events: step events as each stage completes, then a result event with the full payload, then done.",
    params: [
      { name: "ip", where: "path", required: true, description: "Public IP address, e.g. 1.1.1.1" },
    ],
    exampleRequest: "curl -N https://your-deployment.example/api/stream/1.1.1.1",
    exampleResponse: `event: step
data: {"message":"target acquired: 1.1.1.1"}

event: step
data: {"message":"querying primary geolocation provider (ip-api.com)"}

event: step
data: {"message":"resolved via ip-api.com"}

event: result
data: {"ip":"1.1.1.1","country":"Australia","city":"South Brisbane", ...}

event: done
data: {"ok":true}`,
    notes: "Rate limited at 30 requests per minute per IP by default, same as batch.",
  },
  {
    method: "GET",
    path: "/api/stats",
    summary: "Usage counters for this instance since it started: total lookups, top countries and ISPs, recent lookups, and cache state.",
    params: [],
    exampleRequest: "curl https://your-deployment.example/api/stats",
    exampleResponse: `{
  "status": true,
  "uptimeSeconds": 3612,
  "totalLookups": 148,
  "topCountries": [{ "name": "United States", "count": 42 }],
  "topIsps": [{ "name": "Google LLC", "count": 19 }],
  "recentLookups": [{ "ip": "8.8.8.8", "country": "United States", "city": "Ashburn", "at": 1765500000000 }],
  "cache": { "items": 37, "maxItems": 500, "ttlSeconds": 300 }
}`,
  },
  {
    method: "GET",
    path: "/api/health",
    summary: "Uptime, cache state, and total lookups, for uptime monitors. Excluded from rate limiting.",
    params: [],
    exampleRequest: "curl https://your-deployment.example/api/health",
    exampleResponse: `{
  "status": true,
  "uptime": 3612.4,
  "cache": { "items": 37, "maxItems": 500, "ttlSeconds": 300 },
  "totalLookups": 148
}`,
  },
  {
    method: "GET",
    path: "/api/",
    summary: "Endpoint index for the API.",
    params: [],
    exampleRequest: "curl https://your-deployment.example/api/",
    exampleResponse: `{
  "status": true,
  "endpoints": {
    "lookup": "/api/lookup/<ip>",
    "self": "/api/lookup/self",
    "batch": "/api/batch?ips=8.8.8.8,1.1.1.1",
    "cidr": "/api/cidr?input=192.168.1.0/24",
    "stream": "/api/stream/<ip>",
    "stats": "/api/stats",
    "health": "/api/health"
  }
}`,
  },
];
