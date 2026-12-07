<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0A0F0A&height=180&section=header&text=ip-intel-api&fontSize=48&fontColor=4AF626&fontAlignY=40&desc=Geolocation%20%C2%B7%20ASN%20%C2%B7%20Reverse%20DNS%20%C2%B7%20CIDR%20%C2%B7%20Risk%20scoring&descAlignY=62&descFontSize=15&descFontColor=C8FFD4" width="100%">

<br>

[![Node](https://img.shields.io/badge/Node-18%2B-4AF626?style=for-the-badge&logo=node.js&logoColor=black)](https://nodejs.org)
[![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://vercel.com)
[![Render](https://img.shields.io/badge/Deploy-Render-46E3B7?style=for-the-badge&logo=render&logoColor=white)](https://render.com)
[![License](https://img.shields.io/badge/License-AGPL--3.0-4AF626?style=for-the-badge)](LICENSE)

<br>

**A self-hosted IP intelligence API with a black-and-green terminal UI.**
Geolocation, ASN, reverse DNS, local time, currency, CIDR tools, and a proxy/hosting risk heuristic — with automatic provider fallback.

<br>

[Features](#features) · [Quick Start](#quick-start) · [Terminal UI](#terminal-ui) · [API Reference](#api-reference) · [Architecture](#architecture) · [Deployment](#deployment)

</div>

---

## Features

<table>
<tr>
<td width="50%">

**Lookup**
- Geolocation: country, region, city, zip, coordinates
- ISP, organization, and ASN
- IPv4 **and** IPv6 support throughout
- Automatic fallback: ip-api.com \u2192 ipwho.is if the primary fails
- In-memory caching to avoid re-hitting upstream on repeat lookups

</td>
<td width="50%">

**Enrichment (computed, not just passed through)**
- Reverse DNS (PTR) via direct DNS query
- Current local time at the resolved location
- Currency, calling code, languages, flag \u2014 from a built-in country table
- Great-circle distance from a reference point
- Heuristic proxy/VPN/hosting risk score

</td>
</tr>
<tr>
<td>

**Tools**
- Batch lookup, up to 20 IPs per request
- IPv4 CIDR calculator: network, broadcast, netmask, usable range
- Basic IPv6 subnet sizing
- Live usage stats: total lookups, top countries, top ISPs

</td>
<td>

**Interface**
- Black-and-green terminal UI, no build step
- Real command line: `lookup`, `whoami`, `cidr`, `batch`, `stats`, `history`
- Live streamed lookup steps over SSE \u2014 not fake delays, the actual steps as they happen
- Command history with arrow-key recall

</td>
</tr>
</table>

---

## Project Structure

```

ip-intel-api/
├── api/
│   └── index.js              # Vercel serverless entrypoint (wraps the same Express app)
├── src/
│   ├── app.js                 # Express app - works standalone or imported
│   ├── config/env.js
│   ├── lib/
│   │   ├── logger.js
│   │   ├── cache.js           # In-memory LRU + TTL
│   │   └── stats.js           # Usage counters, powers the stats panel
│   ├── middleware/
│   │   ├── rateLimiter.js
│   │   └── errorHandler.js
│   ├── providers/
│   │   ├── ipapi.js           # ip-api.com client
│   │   └── ipwhois.js         # ipwho.is fallback client
│   ├── services/
│   │   ├── lookupService.js   # Orchestrates provider + fallback + cache + enrichment
│   │   ├── enrichment.js      # Reverse DNS, local time, distance, risk score
│   │   ├── cidr.js            # IPv4/IPv6 subnet calculator
│   │   └── validate.js        # IPv4 + IPv6 classification
│   ├── data/
│   │   └── countries.js       # Calling codes, currency, languages; flags computed algorithmically
│   └── routes/
│       ├── index.js
│       ├── lookup.js          # GET /lookup/:ip, /lookup/self
│       ├── batch.js
│       ├── cidr.js
│       ├── stats.js
│       ├── stream.js          # SSE live lookup feed
│       └── health.js
├── public/
│   ├── index.html              # Terminal UI
│   ├── css/style.css
│   └── js/app.js
├── vercel.json
├── render.yaml
├── .env.example
└── package.json

```

---

## Quick Start

```bash
git clone https://github.com/your-username/ip-intel-api
cd ip-intel-api
npm install
cp .env.example .env
npm start
```

Open http://localhost:3000 for the terminal.

No native binaries, no headless browser \u2014 this one runs anywhere Node runs, including Vercel's serverless functions.

---

Terminal UI

Type commands directly at the prompt, or paste a bare IP to look it up immediately.

Command Description
lookup <ip> Full geolocation + ASN + risk lookup, streamed live
<bare ip> Shorthand \u2014 typing an IP alone runs lookup on it
whoami Look up your own public IP
cidr <cidr> Subnet calculator, e.g. cidr 10.0.0.0/24
batch <ip1,ip2,...> Batch lookup, up to 20 at once
stats Usage statistics for this instance
history Show command history
clear Clear the terminal
help List commands

Arrow keys (\u2191/\u2193) recall previous commands, matching a real shell.

---

API Reference

All responses are JSON except /api/stream/:ip, which is Server-Sent Events.

GET /api/lookup/:ip

```bash
curl https://your-deployment/api/lookup/8.8.8.8
```

Returns geolocation, ISP/ASN, reverse DNS, local time, country metadata, and a risk score. Rejects private/reserved addresses and invalid input with a 400.

Optional query params: refLat, refLon \u2014 compute distance from a reference point.

GET /api/lookup/self

Resolves the caller's own public IP (from the request's connection) and runs the same enrichment.

GET /api/batch?ips=8.8.8.8,1.1.1.1

Resolves multiple IPs in parallel. Max 20 per request (MAX_BATCH_SIZE).

GET /api/cidr?input=192.168.1.0/24

IPv4: network, broadcast, netmask, wildcard mask, first/last usable, total/usable host counts.
IPv6: network prefix and total address count (no broadcast concept in IPv6).

GET /api/stream/:ip

SSE stream of the actual lookup process: step events as each stage completes, then a result event with the full payload, then done.

GET /api/stats

```json
{
  "uptimeSeconds": 3612,
  "totalLookups": 148,
  "topCountries": [{ "name": "United States", "count": 42 }],
  "topIsps": [{ "name": "Google LLC", "count": 19 }],
  "cache": { "items": 37, "maxItems": 500 }
}
```

GET /api/health

Uptime, cache stats, total lookups \u2014 for uptime monitors.

---

Response Shape

```json
{
  "status": true,
  "ip": "8.8.8.8",
  "country": "United States",
  "countryCode": "US",
  "region": "Virginia",
  "city": "Ashburn",
  "lat": 39.0437,
  "lon": -77.4875,
  "timezone": "America/New_York",
  "localTime": "Saturday, September 26, 2026 at 3:14:02 PM EDT",
  "isp": "Google LLC",
  "asn": "AS15169",
  "asnName": "GOOGLE",
  "mobile": false,
  "proxy": false,
  "hosting": true,
  "reverseHost": "dns.google",
  "countryMeta": { "name": "United States", "callingCode": "+1", "currency": "USD", "languages": ["English"], "flag": "\ud83c\uddfa\ud83c\uddf8" },
  "risk": { "score": 30, "level": "moderate", "reasons": ["datacenter or hosting IP"], "note": "heuristic based on available signals, not a definitive verdict" },
  "provider": "ip-api.com",
  "cached": false,
  "classification": { "valid": true, "version": 4, "type": "public", "isPrivate": false }
}
```

---

Architecture

System Overview

```mermaid
flowchart TB
    classDef client fill:#0A0F0A,stroke:#4AF626,stroke-width:2px,color:#C8FFD4
    classDef server fill:#0F1A0F,stroke:#4AF626,stroke-width:2px,color:#C8FFD4
    classDef service fill:#0A1A0A,stroke:#4AF626,stroke-width:1px,color:#C8FFD4
    classDef provider fill:#1A0F0A,stroke:#FF8C42,stroke-width:2px,color:#FFD4B8
    classDef external fill:#1A1A0A,stroke:#FFD700,stroke-width:2px,color:#FFF8C8
    classDef cache fill:#0A0F1A,stroke:#4A9EFF,stroke-width:2px,color:#C8E4FF

    C1["Client<br/>Terminal UI<br/>SSE / REST"]:::client
    C2["External<br/>HTTP Client<br/>curl / SDK"]:::client

    API["Express Application<br/>Router · Middleware · Rate Limit"]:::server

    subgraph LAYER["Service Layer"]
        direction LR
        LS["lookupService<br/>orchestration"]:::service
        EN["enrichment<br/>reverse DNS · time · risk"]:::service
        CI["cidr<br/>subnet calculator"]:::service
        VA["validate<br/>IPv4 / IPv6"]:::service
    end

    CACHE[("LRU Cache<br/>TTL 300s<br/>max 500")]:::cache
    STATS[("Stats<br/>counters")]:::cache

    P1["ip-api.com<br/>primary provider"]:::provider
    P2["ipwho.is<br/>fallback provider"]:::provider

    DNS["DNS Resolver<br/>PTR lookup"]:::external
    CT["Countries Table<br/>built-in metadata"]:::external

    C1 -->|"REST / SSE"| API
    C2 -->|"REST"| API
    API --> LAYER
    LS --> CACHE
    LS --> STATS
    LS -->|"primary"| P1
    LS -.->|"fallback"| P2
    LS --> EN
    EN --> DNS
    EN --> CT
    API --> CI
    API --> VA
    CI --> CACHE
    VA --> CACHE
```

---

Request Lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant U as User / Client
    participant API as Express API
    participant V as validate
    participant C as Cache
    participant S as lookupService
    participant P1 as ip-api.com
    participant P2 as ipwho.is
    participant E as enrichment
    participant D as DNS Resolver

    U->>API: GET /api/lookup/8.8.8.8
    API->>V: classify address
    V-->>API: valid version 4 type public

    API->>C: check cache key 8.8.8.8
    alt cache hit
        C-->>API: cached payload
    else cache miss
        API->>S: resolve 8.8.8.8
        S->>P1: GET /json/8.8.8.8
        alt primary success
            P1-->>S: geo + ASN data
        else primary failure / timeout
            S->>P2: GET /8.8.8.8
            P2-->>S: geo + ASN data
        end
        S->>E: enrich payload
        E->>D: dns.reverse 8.8.8.8
        D-->>E: PTR record
        E-->>S: enriched payload
        S->>C: store result TTL 300s
        S-->>API: full response
    end

    API-->>U: 200 JSON payload
```

---

Provider Fallback Strategy

```mermaid
flowchart LR
    classDef start fill:#0A0F0A,stroke:#4AF626,stroke-width:2px,color:#C8FFD4
    classDef ok fill:#0A1A0A,stroke:#4AF626,stroke-width:2px,color:#C8FFD4
    classDef fail fill:#1A0A0A,stroke:#FF4444,stroke-width:2px,color:#FFC8C8
    classDef wait fill:#1A1A0A,stroke:#FFD700,stroke-width:2px,color:#FFF8C8

    START(["Incoming<br/>lookup"]):::start
    P1["Try ip-api.com<br/>timeout 8s"]:::wait
    OK1["Return payload<br/>provider: ip-api.com"]:::ok
    P2["Try ipwho.is<br/>timeout 8s"]:::wait
    OK2["Return payload<br/>provider: ipwho.is"]:::ok
    ERR["502 Bad Gateway<br/>both providers down"]:::fail

    START --> P1
    P1 -->|"2xx"| OK1
    P1 -->|"4xx / 5xx / timeout"| P2
    P2 -->|"2xx"| OK2
    P2 -->|"4xx / 5xx / timeout"| ERR
```

---

Data Flow Layers

```
┌───────────────────────────────────────────────────────────────────────┐
│  LAYER 4 · PRESENTATION                                               │
│  ─────────────────────────────────────────────────────────────────    │
│  ▸ Terminal UI (public/index.html)                                    │
│  ▸ Command parser · SSE consumer · arrow-key history                  │
├───────────────────────────────────────────────────────────────────────┤
│  LAYER 3 · API                                                        │
│  ─────────────────────────────────────────────────────────────────    │
│  ▸ Express Router · CORS · Rate Limiter · Error Handler               │
│  ▸ REST endpoints · SSE endpoint                                      │
├───────────────────────────────────────────────────────────────────────┤
│  LAYER 2 · SERVICE                                                    │
│  ─────────────────────────────────────────────────────────────────    │
│  ▸ lookupService — orchestration, cache coordination                  │
│  ▸ enrichment — reverse DNS, local time, risk scoring                 │
│  ▸ cidr — subnet math                                                 │
│  ▸ validate — IPv4 / IPv6 classification                              │
├───────────────────────────────────────────────────────────────────────┤
│  LAYER 1 · PROVIDER                                                   │
│  ─────────────────────────────────────────────────────────────────    │
│  ▸ ip-api.com (primary)                                               │
│  ▸ ipwho.is (fallback)                                                │
├───────────────────────────────────────────────────────────────────────┤
│  LAYER 0 · INFRASTRUCTURE                                             │
│  ─────────────────────────────────────────────────────────────────    │
│  ▸ LRU cache · stats counters · pino logger · DNS resolver            │
└───────────────────────────────────────────────────────────────────────┘
```

---

Deployment

Vercel

No Dockerfile, no native dependencies \u2014 this deploys as a standard serverless function.

```bash
npm i -g vercel
vercel
```

vercel.json routes every request through api/index.js, which is the same Express app used standalone \u2014 one code path for both deployment targets, not two to maintain.

Render / any Node host

```bash
npm install
npm start
```

render.yaml is included for one-click Render deployment (env: node, no Docker needed).

---

Configuration

Variable Default Description
PORT 3000 Server port
TRUST_PROXY_HOPS 1 Number of reverse proxy hops in front of the app \u2014 affects whoami's IP detection. If you sit behind Cloudflare and your host's own proxy (two hops), set this to 2.
PROVIDER_TIMEOUT_MS 8000 Per-provider request timeout
CACHE_TTL_SECONDS 300 How long a lookup result is cached
CACHE_MAX_ITEMS 500 Max cached entries (LRU eviction)
RATE_LIMIT_WINDOW_MS / RATE_LIMIT_MAX 60000 / 120 Per-IP rate limit, general API (/api/health excluded)
RATE_LIMIT_HEAVY_MAX 30 Per-IP rate limit, heavy endpoints (/api/batch, /api/stream)
MAX_BATCH_SIZE 20 Max IPs per /api/batch call
ALLOWED_ORIGINS http://localhost:3000,http://127.0.0.1:3000 CORS origin allowlist (comma-separated; add the live origin at deploy)

On TRUST_PROXY_HOPS: get this wrong and rate limiting silently misbehaves \u2014 either every user shares one bucket (too permissive) or the limiter throws validation warnings (too strict). Check your platform's actual proxy chain (inspect x-forwarded-for on an incoming request) rather than guessing.

---

Architecture Notes

Why two providers. ip-api.com is the primary source. If it fails or times out, the request automatically retries against ipwho.is before giving up \u2014 the caller never sees a provider-specific outage unless both are down, in which case they get a clear 502 explaining that, not a misleading passthrough of whatever status code the failing provider happened to return.

Why reverse DNS is done locally, not via a provider field. ip-api.com can return a reverse field, but it's not always populated. This API always additionally runs its own dns.reverse() lookup and uses whichever result is available \u2014 one less thing depending entirely on a single upstream.

Risk score is a heuristic, not a verdict. It's a simple weighted signal (proxy flag, hosting flag, missing ISP data) meant to flag IPs worth a second look, not a ground-truth fraud determination. The API response and UI both label it as such.

---
## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js 18+, Express |
| HTTP client | axios |
| Providers | ip-api.com (primary), ipwho.is (fallback) |
| Logging | Pino |
| Frontend | Vanilla JS terminal emulator, no build step, no framework |
| Deployment | Vercel (serverless) or any Node host |

---

Legal

Respect ip-api.com's and ipwho.is's terms of service and rate limits. This tool is for legitimate network diagnostics, development, and IP intelligence \u2014 not for scanning or targeting systems you don't have permission to inspect.

---

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0A0F0A&height=100&section=footer" width="100%">

Built with Node.js and Express

</div>

## License
Copyright (C) 2026 Raihan A. (raihan-rifat07).
Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0). See LICENSE for the full text.
