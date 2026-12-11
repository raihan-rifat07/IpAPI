<div align="center">

<img src="assets/logo.svg" width="72" alt="Tracker" />

# Tracker

**IP intelligence for the web, the terminal and your own apps.**
Offline-first geolocation, multi-provider consensus, threat feeds, DNS / WHOIS / ASN tooling, a REST API, an advanced CLI and a full-screen terminal UI.

<img src="assets/og.png" alt="Tracker preview" width="860" />

</div>

<p align="center">
  <a href="https://github.com/raihan-rifat07/IpAPI/actions/workflows/ci.yml"><img src="https://github.com/raihan-rifat07/IpAPI/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-black.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-black.svg" alt="Node >= 20" />
  <a href="https://github.com/raihan-rifat07/IpAPI/stargazers"><img src="https://img.shields.io/github/stars/raihan-rifat07/IpAPI?style=flat&color=black" alt="Stars" /></a>
  <a href="https://github.com/raihan-rifat07/IpAPI/network/members"><img src="https://img.shields.io/github/forks/raihan-rifat07/IpAPI?style=flat&color=black" alt="Forks" /></a>
  <a href="https://github.com/raihan-rifat07/IpAPI/issues"><img src="https://img.shields.io/github/issues/raihan-rifat07/IpAPI?style=flat&color=black" alt="Issues" /></a>
</p>

> [!NOTE]
> No API key required. Tracker works offline from its bundled GeoIP databases and cross-checks free remote providers when outbound internet is available. Optional provider keys (`IPINFO_TOKEN`, `ABUSEIPDB_KEY`, `VIRUSTOTAL_KEY`) only add extra signals.

> [!WARNING]
> Remote providers have their own rate limits. The built-in limiter defaults to 120 requests/minute per IP (`TRACKER_RATE_LIMIT`); raise it only on instances you control, and set `TRACKER_TRUST_PROXY` correctly behind a reverse proxy so limits apply per real client.

> [!IMPORTANT]
> Port scan, ping and traceroute refuse private and loopback targets unless `TRACKER_ALLOW_PRIVATE_PROBES` is enabled. Leave it off on any public deployment.

> [!TIP]
> Every lookup is also available as a live stream (`/api/ip/{target}/stream`, SSE) and as plain text (`curl localhost:8787/ip`), so scripts never need to parse the web UI.

## Table of contents

- [Demo](#demo)
- [Preview](#preview)
- [Features](#features)
- [Quick start](#quick-start)
- [CLI](#cli)
- [REST API](#rest-api)
- [Configuration](#configuration)
- [Deploy](#deploy)
- [Docker](#docker)
- [Project layout](#project-layout)
- [Notes](#notes)
- [License](#license)

---

## Demo

<p align="center"><img src="docs/demo/tracker-demo.gif" alt="Tracker demo" width="860" /></p>

Full quality video: [`docs/demo/tracker-demo.mp4`](docs/demo/tracker-demo.mp4). Regenerate it with `node scripts/demo.cjs` while the server is running (`TRACKER_URL=http://127.0.0.1:8787`).

## Preview

| Explorer | Lookup with globe |
| --- | --- |
| ![Explorer](docs/screenshots/home.png) | ![Lookup](docs/screenshots/lookup.png) |

| Explorer (dark) | Explorer (light) |
| --- | --- |
| ![Explorer dark](docs/screenshots/explorer-dark.png) | ![Explorer light](docs/screenshots/explorer-light.png) |

| Compare providers | Command palette |
| --- | --- |
| ![Compare](docs/screenshots/compare.png) | ![Palette](docs/screenshots/palette.png) |

| Tools | API reference |
| --- | --- |
| ![Tools](docs/screenshots/tools.png) | ![API](docs/screenshots/api.png) |

<p align="center"><img src="docs/screenshots/mobile.png" width="260" alt="Mobile" /></p>

Screenshots are rendered by a real browser from the bundled offline database (`scripts/screenshots.cjs`).

## Features

**Engine** (`packages/core`)
- Offline GeoIP (MaxMind-format city + ASN databases) that works with zero network access
- Hedged remote providers: ipapi.is, ipwho.is, ip-api, GeoJS, FreeIPAPI, ipapi.co, plus ipinfo with your token
- Strategies: `local`, `fallback`, `merge`, with per-field consensus and spread in km
- Threat intelligence: downloadable feeds (VPN, Tor, datacenter, malware, attackers), DNSBL checks, Shodan InternetDB, optional AbuseIPDB and VirusTotal
- Risk score 0-100 with explained reasons, network classification, cloud detection
- Tools: DNS, RDAP whois, ASN (RIPEstat), CIDR calculator, IP converter, TCP port scan, TCP ping, traceroute, email header tracing
- Country facts, timezone, sunrise / sunset, moon phase

**Web UI** (`apps/web`) — React 19, TypeScript, Tailwind v4
- Floating navbar and action bar, command palette (`Ctrl/Cmd+K`), dark and light themes
- Real-Earth animated globe: continents, borders, ice caps, live day / night terminator, drifting clouds, stars, drag to spin and auto-rotation
- Flat map with arcs, animated lookup pipeline, risk ring, splash intro, typewriter search, aurora background
- Compare, live traceroute, batch lookup with export, watchlist, tools, API reference
- Six languages (English, Bangla, Hindi, Spanish, French, Arabic with RTL)
- Installable as a PWA

**CLI and TUI** (`apps/cli`)
- Eight output formats: table, json, yaml, csv, ndjson, geojson, kml, md
- `--field` extraction, stdin / file batches, braille world map in the terminal
- `tracker tui` full-screen interface, `tracker gui` standalone app window

**Server** (`apps/server`)
- Hono REST API with SSE streaming, rate limiting, CORS, trust-proxy modes
- Serves the built web UI and plain-text endpoints (`/ip`, `/country`, `/city`, ...)

## Quick start

```bash
npm install
npm run build
npm start
```

Open http://127.0.0.1:8787.

Development with hot reload:

```bash
npm run dev
```

## CLI

```bash
npm run cli -- 8.8.8.8
npm run cli -- me --map
npm run cli -- compare 1.1.1.1
npm run cli -- batch -i ips.txt -f csv -o result.csv
npm run cli -- lookup 8.8.8.8 --field location.country
npm run cli -- dns example.com -t A,MX
npm run cli -- whois AS13335
npm run cli -- blocklist 203.0.113.9
npm run cli -- cidr 10.0.0.0/22
npm run cli -- trace 1.1.1.1 --map
cat headers.txt | npm run cli -- email
npm run cli -- tui
npm run cli -- gui
```

After `npm run build` the binary is `apps/cli/dist/index.js` (`npm link -w @tracker/cli` exposes `tracker`).

Global options: `-f/--format`, `-j/--json`, `-s/--strategy`, `-l/--lang`, `-p/--providers`, `--no-intel`, `--fresh`, `--field`, `-m/--map`, `--no-color`, `-q/--quiet`.

Persistent settings live in `~/.config/tracker/config.json`:

```bash
npm run cli -- config ipinfo YOUR_TOKEN
npm run cli -- config strategy merge
npm run cli -- config --path
```

`tracker blocklist` exits with code 2 when the target is listed, which makes it usable in scripts.

Terminal UI keys: `Tab` / `Shift+Tab` switch panels, `Enter` run, `Up/Down` history, `Ctrl+U` clear, `Esc` quit.

## REST API

Short, resource-style URLs under `/api`. Every route is documented and testable in the web UI under **API**, and `GET /api/endpoints` returns the index as JSON.

| Method | URL | Purpose |
| --- | --- | --- |
| GET | `/api/me` | Your own address |
| GET | `/api/ip/{target}` | Full lookup for an IP, hostname or ASN |
| GET | `/api/ip/{target}/stream` | Same lookup, streamed step by step (SSE) |
| GET | `/api/ip/{target}/map` | PNG map pinned at the address |
| GET | `/api/ip/{target}/compare` | Providers side by side |
| GET | `/api/ip/{target}/intel` | Exposure and reputation extras |
| GET | `/api/ip/{target}/blocklist` | DNSBL and feed check |
| GET | `/api/ip/{target}/ports?ports=22,80` | Port scan |
| GET | `/api/ip/{target}/ping?port=443` | TCP latency |
| GET | `/api/ip/{target}/trace` | Traceroute (SSE) |
| GET | `/api/ip/{ip}/convert` | Decimal, hex, binary, PTR |
| GET | `/api/dns/{host}?type=A,MX` | DNS records |
| GET | `/api/whois/{target}` | RDAP for an IP, domain or ASN |
| GET | `/api/asn/{asn}` | ASN details |
| GET | `/api/cidr/10.0.0.0/22` | Subnet calculator |
| GET | `/api/map?lat=23.7&lng=90.4&zoom=5` | PNG map at coordinates (`?ip=` also works) |
| POST | `/api/batch` | `{ "targets": [...] }`, up to 100 |
| POST | `/api/email` | Raw email headers |
| GET | `/api/providers`, `/api/feeds`, `/api/stats`, `/api/health` | Operations |

Query options on lookups: `lang`, `strategy`, `providers`, `intel=0`, `fresh=1`.

Plain text: `curl localhost:8787/ip`, `/country`, `/city`, `/asn`, `/org`, `/tz`, `/loc`, `/region`, `/hostname`, `/json`.

## Configuration

Copy `.env.example` to `.env` or export the variables.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` / `HOST` | `8787` / `127.0.0.1` | Listen address |
| `TRACKER_FEEDS` | `cache` (CLI), `auto` (serve) | `off`, `cache` or `auto` download |
| `TRACKER_TRUST_PROXY` | `none` | How to read the client IP behind a proxy |
| `TRACKER_RATE_LIMIT` | `120` | Requests per minute per IP, `0` disables |
| `TRACKER_CORS_ORIGIN` | `*` | Allowed origin |
| `TRACKER_DATA_DIR` | `~/.cache/tracker` | Feeds and cache |
| `TRACKER_PROVIDERS` | all free | Comma separated provider ids |
| `TRACKER_ALLOW_PRIVATE_PROBES` | off | Allow port / ping / trace to private ranges |
| `IPINFO_TOKEN`, `IPAPI_IS_KEY`, `ABUSEIPDB_KEY`, `VIRUSTOTAL_KEY` | unset | Optional keyed providers |

Port scans, ping and traceroute refuse private and loopback targets unless `TRACKER_ALLOW_PRIVATE_PROBES` is enabled.

## Deploy

**Render** (recommended, full feature set including feeds, port scan, ping and traceroute): push the repo, create a Blueprint from `render.yaml`. It builds the Dockerfile and serves the web UI and API from one URL.

**Vercel**: import the repo. `vercel.json` builds the web UI to static files and bundles the API into `api/index.js` (`npm run build:vercel`). Serverless limits apply: threat feeds are off, and port scan, ping and traceroute are unavailable.

Once deployed, the same base URL serves everything:

```
https://your-app.example/              web UI
https://your-app.example/api/...       REST API
https://your-app.example/ip            plain text IP
```

Set `TRACKER_CORS_ORIGIN` to your own origin if you do not want the API open to every site.

## Docker

```bash
docker build -t tracker .
docker run -p 8787:8787 -v tracker-data:/data tracker
```

Behind a reverse proxy set `TRACKER_TRUST_PROXY` so rate limiting sees real client addresses.

## Project layout

```
packages/core    engine, providers, intel, tools
apps/server      Hono API and static hosting
apps/web         React web UI
apps/cli         commander CLI and Ink terminal UI
scripts          screenshot and asset generator
```

## Notes

- Remote providers need outbound internet. Without it Tracker falls back to the offline database and says so in the result.
- Offline accuracy is city level where the database has it, otherwise country level.
- Test suite: `npm test`. Type checks: `npm run typecheck`.

## License

MIT
