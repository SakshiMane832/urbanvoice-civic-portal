# UrbanVoice — Speak Up & Stay Informed

> Citizen civic portal for reporting issues (potholes, streetlights, garbage, water, more), tracking real-time resolution status, and receiving city announcements. Includes an admin portal with multi-role ward scoping, geospatial duplicate detection, and an in-app notification center.

![License](https://img.shields.io/badge/license-MIT-blue)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)
![Made with Next.js](https://img.shields.io/badge/Next.js-16-black)

## ✨ Features

### Citizen Portal
- **Report civic issues** with category, ward, photo upload, and anonymous option
- **Track tickets** by ID with live resolution timeline (polling every 5s)
- **4 view modes** — Feed (announcements + recent issues), Trending (top upvoted), Map View (OpenStreetMap embed), Heatmap (ward density)
- **Ward selector** to scope announcements and issues to your area
- **Auto-geocoding** of submitted issues via OpenStreetMap Nominatim

### Admin Portal
- **Multi-admin roles** — super-admin (city-wide) + ward officers (scoped to assigned ward)
- **Issue queue** with filters (status, category, priority, sort), auto-refresh every 10s
- **Issue detail** with status update, priority change, assignment, public notes
- **Broadcast announcements** with category, priority, ward targeting, pin toggle
- **Notification center** — bell icon with unread badge, 4 notification types (new-issue, status-change, broadcast, duplicate-flag), auto-refresh every 15s

### Smart Features
- **Geospatial duplicate detection** — Haversine distance check (250m radius) when a new issue is submitted
- **Ward-scoped delivery** — ward officers only see their ward's issues, stats, and notifications
- **Real-time updates** — polling for issue timelines, admin queue, and notifications

## 🚀 Quick Start

```bash
git clone https://github.com/<your-username>/urbanvoice-civic-portal.git
cd urbanvoice-civic-portal
bun install          # or npm install
bun run db:push      # initialize SQLite database
bun run dev          # start dev server on http://localhost:3000
bun run scripts/seed-urban-voice.ts   # load 8 sample issues + 6 announcements (optional)
```

**Demo admin accounts** (visible on the login screen):
- `admin / city2026` — Super Admin, full city-wide access
- `bandra / ward2026` — Ward Officer, Ward 7 — Bandra West
- `andheri / ward2026` — Ward Officer, Ward 3 — Andheri East

## 🏗️ Tech Stack

- **Next.js 16** (App Router) + **TypeScript 5** + **React 19**
- **Tailwind CSS 4** + **shadcn/ui** (New York)
- **Prisma ORM** + **SQLite**
- **OpenStreetMap Nominatim API** (geocoding) + **OSM embed iframe** (map view)
- **Framer Motion** for transitions
- **Custom cookie-based auth** (HTTP-only, 8-hour TTL)

## 📐 Architecture

```
Citizen submits issue → auto-geocode → duplicate detection → DB + notification
Admin updates status → timeline comment + notification → ward officer sees it
```

| File | Purpose |
| --- | --- |
| `src/lib/urban-voice.ts` | Domain logic: ticket IDs, status flow, geocoding, Haversine, notifications |
| `src/lib/urban-voice-seed.ts` | Sample data |
| `src/app/api/uv/*` | 11 API routes for announcements, issues, notifications, stats, auth |

## 🗺️ Map View

Uses OpenStreetMap's free embed API — no API key, no external JS library. Issues are auto-geocoded server-side via Nominatim when submitted.

## 🤝 Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). PRs welcome!

## 📜 License

MIT — see [LICENSE](./LICENSE).
