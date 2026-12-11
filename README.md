<div align="center">

<img src="public/logo.svg" alt="IP Intel logo" width="88" height="88">

# IP Intel API

**Geolocation, ASN, reverse DNS, CIDR tools, and risk scoring for any public IP address — with a web UI and a no-key JSON API.**

[![CI](https://img.shields.io/github/actions/workflow/status/raihan-rifat07/IpAPI/ci.yml?branch=main&style=for-the-badge&label=CI&color=171717)](https://github.com/raihan-rifat07/IpAPI/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-171717?style=for-the-badge)](LICENSE)
[![Node](https://img.shields.io/badge/Node-18%2B-171717?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org)
[![Stars](https://img.shields.io/github/stars/raihan-rifat07/IpAPI?style=for-the-badge&color=171717)](https://github.com/raihan-rifat07/IpAPI/stargazers)
[![Forks](https://img.shields.io/github/forks/raihan-rifat07/IpAPI?style=for-the-badge&color=171717)](https://github.com/raihan-rifat07/IpAPI/network/members)
[![Issues](https://img.shields.io/github/issues/raihan-rifat07/IpAPI?style=for-the-badge&color=171717)](https://github.com/raihan-rifat07/IpAPI/issues)

[Features](#features) · [Screenshots](#screenshots) · [Quick start](#quick-start) · [API reference](#api-reference) · [Configuration](#configuration) · [Deployment](#deployment) · [License](#license)

</div>

---

> [!NOTE]
> No API key is required. Every endpoint is a plain `GET` that returns JSON — the only exception is `/api/stream/:ip`, which streams Server-Sent Events.

> [!WARNING]
> Lookups depend on upstream geolocation providers (ip-api.com, with ipwho.is as automatic fallback). If both are unreachable, lookups return `502`. Rate limits apply per IP: 120 requests/minute generally, 30/minute on `/api/batch` and `/api/stream`.

## Table of contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [API reference](#api-reference)
- [Configuration](#configuration)
- [Project structure](#project-structure)
- [Deployment](#deployment)
- [Architecture notes](#architecture-notes)
- [License](#license)

## Features

**Lookup**

- Geolocation: country, region, city, postal code, coordinates, timezone
- ISP, organization, and ASN, for IPv4 and IPv6
- Automatic provider fallback: ip-api.com → ipwho.is
- In-memory LRU cache (300s TTL by default) so repeat lookups skip upstream
- Live streamed lookup steps over SSE — the actual stages, not fake delays

**Enrichment (computed, not just passed through)**

- Reverse DNS (PTR) via a direct DNS query
- Current local time at the resolved location
- Currency, calling code, and languages from a built-in country table
- Great-circle distance from an optional reference point (`refLat` / `refLon`)
- Heuristic proxy / VPN / hosting risk score with reasons

**Tools**

- Batch lookup, up to 20 IPs per request, per-row error reporting
- IPv4 CIDR calculator: network, broadcast, netmask, wildcard mask, usable range, host counts
- IPv6 subnet sizing: prefix and total address count
- Live usage stats: total lookups, top countries, top ISPs, cache state

**Interface**

- React + Vite + TypeScript web UI: lookup, CIDR calculator, batch, and API docs
- Recent lookups kept in the browser, copy-JSON on every result
- Hardened Express backend: helmet CSP, CORS allowlist, per-IP rate limiting

## Screenshots

### IP lookup

![IP lookup result for 8.8.8.8](docs/screenshots/home.png)

### CIDR calculator

![CIDR calculator result for 192.168.1.0/24](docs/screenshots/cidr.png)

## Quick start

```bash
git clone https://github.com/raihan-rifat07/IpAPI.git
cd IpAPI
npm install
cp .env.example .env
npm run build
npm start
```

Open <http://localhost:3000> for the web UI, or call the API directly:

```bash
curl http://localhost:3000/api/lookup/8.8.8.8
```

For frontend development with hot reload, run the API and Vite side by side:

```bash
npm run dev:server   # Express API on :3000
npm run dev          # Vite UI on :5173, proxying /api to Express
```

## API reference

All responses are JSON except `/api/stream/:ip` (Server-Sent Events). Errors share one shape:

```json
{ "status": false, "error": "\"notanip\" is not a valid IP address" }
```

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/lookup/:ip` | Full lookup for one public IP |
| `GET` | `/api/lookup/self` | Lookup for the caller's own public IP |
| `GET` | `/api/batch?ips=8.8.8.8,1.1.1.1` | Batch lookup, max 20 IPs |
| `GET` | `/api/cidr?input=192.168.1.0/24` | CIDR / subnet calculator |
| `GET` | `/api/stream/:ip` | Lookup streamed as SSE step + result events |
| `GET` | `/api/stats` | Usage counters for this instance |
| `GET` | `/api/health` | Uptime, cache state, total lookups |
| `GET` | `/api/` | Endpoint index |

### `GET /api/lookup/:ip`

| Parameter | In | Required | Description |
|---|---|---|---|
| `ip` | path | Yes | Public IP address, e.g. `8.8.8.8` |
| `refLat` | query | No | Reference latitude; with `refLon`, adds `distanceFromReferenceKm` |
| `refLon` | query | No | Reference longitude; with `refLat`, adds `distanceFromReferenceKm` |

```bash
curl https://your-deployment.example/api/lookup/8.8.8.8
```

```json
{
  "status": true,
  "ip": "8.8.8.8",
  "country": "United States",
  "countryCode": "US",
  "region": "Virginia",
  "city": "Ashburn",
  "zip": "20149",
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
  "distanceFromReferenceKm": null,
  "risk": {
    "score": 70,
    "level": "high",
    "reasons": ["proxy or VPN detected", "datacenter or hosting IP"],
    "note": "heuristic based on available signals, not a definitive verdict"
  },
  "provider": "ip-api.com",
  "cached": false,
  "classification": { "valid": true, "version": 4, "type": "public", "isPrivate": false }
}
```

> [!IMPORTANT]
> Invalid input returns `400`. Private, loopback, and other non-routable addresses also return `400`, with a `classification` object explaining the address type. The risk score is a heuristic based on available signals — not a definitive fraud verdict.

### `GET /api/lookup/self`

Resolves the caller's own public IP from the request connection and runs the same enrichment. If the request arrives through a private or internal hop, the response carries the observed address, its classification, and an explanatory `message` instead of geolocation data.

### `GET /api/batch`

| Parameter | In | Required | Description |
|---|---|---|---|
| `ips` | query | Yes | Comma-separated IP addresses, max 20 (`MAX_BATCH_SIZE`) |

```bash
curl "https://your-deployment.example/api/batch?ips=8.8.8.8,1.1.1.1"
```

Each entry in `results` is either a full lookup payload with `"status": true`, or `{ "ip": "...", "status": false, "error": "..." }` for invalid or private addresses.

### `GET /api/cidr`

| Parameter | In | Required | Description |
|---|---|---|---|
| `input` | query | Yes | CIDR notation, e.g. `192.168.1.0/24` or `2001:db8::/32` |

```bash
curl "https://your-deployment.example/api/cidr?input=192.168.1.0/24"
```

```json
{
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
}
```

### `GET /api/stream/:ip`

The same lookup as `/api/lookup/:ip`, streamed as Server-Sent Events: `step` events as each stage completes, one `result` event with the full payload, then `done`.

```bash
curl -N https://your-deployment.example/api/stream/1.1.1.1
```

```text
event: step
data: {"message":"target acquired: 1.1.1.1"}

event: step
data: {"message":"querying primary geolocation provider (ip-api.com)"}

event: step
data: {"message":"resolved via ip-api.com"}

event: result
data: {"ip":"1.1.1.1","country":"Australia","city":"South Brisbane", ...}

event: done
data: {"ok":true}
```

> [!TIP]
> Building a UI on top of this API? Use `/api/stream/:ip` for single lookups so users see real progress, and `/api/batch` when you have a list — one request instead of twenty.

### `GET /api/stats` and `GET /api/health`

`/api/stats` returns uptime, total lookups, top countries and ISPs, recent lookups, and cache state for the running instance. `/api/health` returns uptime, cache state, and total lookups for uptime monitors, and is excluded from rate limiting.

## Configuration

Copy `.env.example` to `.env` and adjust as needed. Every variable has a working default.

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Server port |
| `NODE_ENV` | `development` | Runtime environment |
| `TRUST_PROXY_HOPS` | `1` | Reverse proxy hops in front of the app; affects self-IP detection and rate limiting |
| `PROVIDER_TIMEOUT_MS` | `8000` | Per-provider request timeout |
| `CACHE_TTL_SECONDS` | `300` | How long a lookup result is cached |
| `CACHE_MAX_ITEMS` | `500` | Max cached entries (LRU eviction) |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate limit window |
| `RATE_LIMIT_MAX` | `120` | Per-IP limit for the general API (`/api/health` excluded) |
| `RATE_LIMIT_HEAVY_MAX` | `30` | Per-IP limit for `/api/batch` and `/api/stream` |
| `MAX_BATCH_SIZE` | `20` | Max IPs per `/api/batch` call |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | CORS origin allowlist, comma-separated; add the live origin at deploy time |

> [!IMPORTANT]
> Get `TRUST_PROXY_HOPS` wrong and rate limiting silently misbehaves — either every user shares one bucket, or the limiter throws validation warnings. Check your platform's actual proxy chain (inspect `x-forwarded-for` on an incoming request) rather than guessing.

## Project structure

```text
IpAPI/
├── api/
│   └── index.js              # Vercel serverless entrypoint (wraps the Express app)
├── server/                   # Express backend (CommonJS)
│   ├── app.js                # App: security headers, API routes, serves the UI build
│   ├── config/env.js         # Environment configuration
│   ├── data/countries.js     # Calling codes, currency, languages
│   ├── lib/                  # Cache (LRU + TTL), stats counters, logger
│   ├── middleware/           # Rate limiting, error handling
│   ├── providers/            # ip-api.com (primary), ipwho.is (fallback)
│   ├── routes/               # lookup, batch, cidr, stream, stats, health
│   └── services/             # Lookup orchestration, enrichment, CIDR math, validation
├── src/                      # React + Vite + TypeScript frontend
│   ├── pages/                # Lookup, CIDR, Batch, API docs
│   ├── features/             # lookup / cidr / batch / docs components
│   ├── components/           # ui primitives and layout (header, footer)
│   ├── hooks/                # Hash routing, recent lookups
│   ├── lib/                  # Formatting helpers
│   ├── services/api.ts       # Typed API client, including the SSE stream
│   ├── styles/style.css      # Design tokens and component styles
│   └── types/index.ts        # API response types
├── public/                   # Logo, robots.txt, llms.txt
├── docs/screenshots/         # README screenshots
├── index.html                # Vite entry
├── vite.config.ts
├── tsconfig.json
├── Dockerfile
├── render.yaml
├── vercel.json
└── package.json
```

## Deployment

### Render

`render.yaml` is included for one-click deployment. It installs dependencies, builds the frontend, and starts the Express server:

```bash
# Render dashboard: New → Blueprint → select this repo
```

### Vercel

```bash
npm i -g vercel
vercel
```

`vercel.json` builds the frontend and routes every request through `api/index.js`, which is the same Express app used standalone — one code path for both targets.

### Docker

```bash
docker build -t ip-intel-api .
docker run -p 3000:3000 ip-intel-api
```

### Any Node host

```bash
npm install
npm run build
npm start
```

Set `ALLOWED_ORIGINS` to your live origin and `TRUST_PROXY_HOPS` to match your proxy chain before going public.

## Architecture notes

**Why two providers.** ip-api.com is the primary source. If it fails or times out, the request automatically retries against ipwho.is before giving up — callers never see a provider-specific outage unless both are down, in which case they get a clear `502` explaining that.

**Why reverse DNS is done locally.** Provider reverse fields are not always populated, so the API also runs its own `dns.reverse()` lookup and uses whichever result is available — one less thing depending entirely on a single upstream.

**Risk score is a heuristic, not a verdict.** It is a simple weighted signal (proxy flag, hosting flag, missing ISP data) meant to flag addresses worth a second look. The API response and the UI both label it as such.

**Tech stack.** Node.js 18+, Express, React 19, Vite, TypeScript. HTTP client: axios. Logging: pino. No database — cache and stats are in-memory per instance.

Respect ip-api.com's and ipwho.is's terms of service and rate limits. This tool is for legitimate network diagnostics, development, and IP intelligence — not for scanning or targeting systems you do not have permission to inspect.

## License

Copyright (C) 2026 Raihan A. (raihan-rifat07).

Licensed under the GNU Affero General Public License v3.0 (AGPL-3.0). See [LICENSE](LICENSE) for the full text.
