# QrForge — Self-Hosted QR Code Workbench

A permanent, free, self-hosted Node.js web application and CLI tool for generating customizable static and dynamic QR codes with analytics, hosted Link-in-Bio pages, batch export, and a REST API.

---

## Prerequisites

- **Node.js `>= 22.5`** (tested on **Node.js `v24.21.0`**) — required for built-in `node:sqlite` and native `process.loadEnvFile()`.
- **npm** (bundled with Node.js).

Verify your installed versions:

```bash
node -v
npm -v
```

---

## Getting Started

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` (or edit the existing `.env`):

```bash
cp .env.example .env
```

Available variables in `.env`:

| Variable   | Description                                      | Default / Example          |
| ---------- | ------------------------------------------------ | -------------------------- |
| `PORT`     | HTTP server port                                 | `3050`                     |
| `QR_URL`   | Default URL pre-loaded in the UI and CLI         | `https://example.com`      |
| `BASE_URL` | Public base URL used for Dynamic QR short links  | `http://localhost:3050`    |

### 3. Start the Web Application

```bash
npm start
```

Open your browser at:

```text
http://localhost:3050
```

### 4. (Optional) Generate QR Files via CLI

To generate `qr-code.png` and `qr-code.svg` directly on disk:

```bash
# Uses QR_URL from .env
npm run generate

# Or pass a custom URL/text
node generate.js "https://example.com"
```

---

## Features

- **11 QR Content Types:** URL (with optional **UTM Campaign Builder**), WiFi, vCard, Email, SMS, WhatsApp, Calendar Event, UPI Pay, Location (`geo:`), Hosted Link-in-Bio, and Plain Text.
- **Visual Customization:**
  - Dot shapes: Square, Rounded, Dots, Diamond
  - Corner eye shapes: Square, Rounded, Circle
  - Solid or linear-gradient foregrounds, optional eye color override, and transparent or custom backgrounds
  - Frames & CTAs: Bottom Banner, Top Banner, Bordered Badge, Speech Bubble, Polaroid Card
  - Custom Logo Upload (`SVG`, `PNG`, `JPG`) with selectable placement (`Center`, `Top Center`, `Bottom Center`, `Left Center`, `Right Center`, `Bottom Right`) and size slider
- **Live Scannability & Contrast Checker:** Calculates WCAG contrast ratio in real time and warns on low contrast.
- **Phone Mockup Preview:** Toggle between standard QR view and mobile device preview.
- **Multi-Format Exports:** `PNG` (512px–4096px), `SVG`, `JPG`, `PDF`, and one-click `Copy SVG`.
- **Dynamic QR Codes & Analytics:** Create editable short links (`/r/:slug`), pause/resume codes, and track scans (timestamp, device type, OS, browser) in SQLite.
- **Batch Generator:** Generate and download multiple QR codes at once from `Label, URL` lines.

---

## Architecture & Database

- **Backend:** Express 5 (`server.js`)
- **QR Engine:** `qrcode` matrix + custom SVG renderer + `sharp` (`PNG`/`JPG`) + `pdfkit` (`PDF`) (`src/qrEngine.js`)
- **Database:** Built-in SQLite via `node:sqlite` (`src/db.js`), stored at `data/qr.db` (`dynamic_codes`, `scan_events`, `bio_pages`)
- **Frontend:** Vanilla HTML/CSS/JS (`public/`) with `localStorage` for saved style presets

---

## REST API

- `GET /health` — Health check
- `GET /api/config` — Public server configuration
- `POST` / `GET /api/qr` — Generate `svg`, `png`, `jpg`, `pdf`, or `json` (SVG + contrast info)
- `GET` / `POST` / `PATCH` / `DELETE /api/dynamic` — Manage dynamic QR codes
- `GET /r/:slug` — Dynamic redirect (`302`) and scan logging
- `POST /api/bio` & `GET /p/:slug` — Create and view hosted Link-in-Bio pages
- `GET /api/analytics` — Aggregated scan analytics
