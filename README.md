# Telegram Management Portal (`Telegram_mini_ver`)

A full-stack, production-ready **Telegram Bot Management Portal** built with **Next.js 14 (App Router)**, **TypeScript**, **Prisma ORM**, and **Tailwind CSS**, powered by the **100% Free-for-Lifetime Official Telegram Bot HTTP API** (plus a Mock Simulator mode for offline development).

---

## Product Launch Video (42s)

[![Watch Telegram Management Portal Launch Video](docs/demo/launch-poster.jpg)](https://github.com/AK1921/Telegram_mini_ver/raw/main/docs/demo/launch-video.mp4)

> **[Watch Full Launch Video (MP4, 42s, 1080p)](https://github.com/AK1921/Telegram_mini_ver/raw/main/docs/demo/launch-video.mp4)** — Showcasing Unified Sign-In, Real-Time Dashboard, Shared Inbox (Desktop & Mobile), WebRTC Voice & Video Calls with Auto-Recording, Subscribers, Unlimited Broadcasts, Visual Chatbot Builder, 50 MB File Transfers, Integrations, Audit Logs, Settings, and Encrypted Bot Configuration.

---

## Latest UI Overview

![Telegram Management Portal — Dashboard](docs/screenshots/dashboard.png)

### System Architecture

![System Architecture](docs/images/architecture.svg)

---

## Navigation Tabs & Feature Guide

The workspace sidebar is organized into four sections (**Overview**, **Engage**, **Automate**, and **System**) with role-based access control (`OWNER`, `ADMIN`, `AGENT`), plus a floating **Voice-Enabled Portal Assistant** available on every page.

| Section | Tab | Route | Access | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| **Overview** | **Dashboard** | `/dashboard` | All Roles | Real-time KPIs, 4-stage delivery funnel, and recent message telemetry |
| **Engage** | **Shared Inbox** | `/inbox` | All Roles | Live 2-way Telegram chat with reply, edit, react, forward, delete, stickers & files |
| **Engage** | **Subscribers** | `/contacts` | All Roles | Manage subscribers, invite links, bulk multi-select sends, and inline chat/calls |
| **Engage** | **Campaigns** | `/campaigns` | All Roles | Launch unlimited free Telegram text & PDF broadcast campaigns |
| **Automate** | **Chatbot Builder** | `/chatbot` | All Roles | Visual Trigger → Condition → Action flow canvas with 5 ready-to-use templates |
| **Automate** | **Message History** | `/messages` | All Roles | Searchable, direction-filterable (`INBOUND`/`OUTBOUND`) delivery log |
| **Automate** | **Files & Documents** | `/files` | All Roles | Upload and send PDFs, images, audio, videos, or any file (up to 50 MB) |
| **System** | **Integrations** | `/integrations` | Admin / Owner | Manage `tg_live_...` API keys, `POST /api/integrations/notify`, and live tester |
| **System** | **Audit Logs** | `/audit-logs` | Admin / Owner | Immutable security & compliance telemetry for logins, keys, and deliveries |
| **System** | **Settings** | `/settings` | All Roles | Update profile, company/workspace name, password, and team user logins |
| **System** | **Bot Configuration** | `/config` | Owner Only | Encrypted `@BotFather` token vault, polling/webhook setup, and bot commands |

---

### Overview

#### 1. Dashboard (`/dashboard`)
- **Primary KPIs:** `Total Sent`, `Delivered`, `Read`, and `Failed` counts with delivery rate and date-range filters (`Today`, `Last 7d`, `Last 30d`).
- **Operational Summary:** Live counts for `Telegram Subscribers`, `Files & Media Sent`, and `Published Chatbot Flows`.
- **4-Stage Delivery Funnel:** Visual progression from `Sent` → `Delivered` → `Read` → `Failed`.
- **Recent Message Log:** Paginated snapshot of the latest inbound and outbound messages.

![Dashboard](docs/screenshots/dashboard.png)

---

### Engage

#### 2. Shared Inbox (`/inbox`)
- **Automatic Live Sync:** Background auto-poller (`getUpdates`) + webhook receiver (`POST /api/telegram/webhook`) deliver incoming Telegram messages in real time without manual refresh.
- **Full Message Actions (Top-Right Dropdown):**
  - **Reply** with quoted message preview inside the chat bubble (`reply_parameters`)
  - **Edit** sent messages live (`editMessageText`)
  - **React** with quick emojis (`👍`, `❤️`, `😂`, `🔥`, `✅`) via `setMessageReaction`
  - **Forward** messages to other connected Telegram subscribers (`forwardMessage`)
  - **Delete** messages from both Telegram (`deleteMessage`) and the database
- **All-File Attachments & Stickers:** Paperclip uploader for **images, audio/songs, videos, PDFs, or any file** (up to 50 MB) + quick Sticker/Emoji tray.
- **Push Notifications & Sound Alerts:** Web Audio API chime + Browser Desktop Push Notifications for new incoming messages.
- **Close Chat & Clean Empty State:** Close active threads anytime with `X`.

![Shared Inbox](docs/screenshots/inbox.png)

#### 3. Subscribers (`/contacts`)
- **Subscriber Directory:** Search by name, phone, Telegram `chat_id`, or `@username`, and filter by connection status.
- **1-Click Invite Links:** Generate `t.me/<bot>?start=link_<id>` links to onboard new subscribers.
- **Bulk Multi-Select Actions:** Select multiple subscribers via checkboxes to **send one PDF, image, or message to all selected users at once**, or bulk delete.
- **Inline Slide-Over Chat Drawer:** Chat directly inside Subscribers with full Reply/React/Edit/Forward/Delete actions plus **Voice & Video Call** room support (`/call/[roomId]`).

![Subscribers](docs/screenshots/subscribers.png)

#### 4. Campaigns (`/campaigns`)
- Launch unlimited free Telegram broadcast campaigns with text and optional PDF/document URLs to all opted-in subscribers or specific groups, immediately or scheduled — no template approval required.

![Broadcast Campaigns](docs/screenshots/campaigns.png)

---

### Automate

#### 5. Chatbot Builder (`/chatbot`)
- **5 Ready-to-Use Templates:**
  1. `Welcome Flow (/start)`
  2. `Keyword Auto-Reply`
  3. `Button Menu Flow`
  4. `Lead Capture Flow` (`Name -> Phone -> City -> Save`)
  5. `Fallback Flow`
- **Trigger → Condition → Action Nodes:** Configure `Send Text`, `Send PDF`, `Send Buttons`, `Save Answer`, and `Forward to Admin`.
- **Test in Telegram & Save Flow:** Dispatch live test messages to your connected Telegram account and publish flows directly to the bot engine.

![Chatbot Builder](docs/screenshots/chatbot.png)

#### 6. Message History (`/messages`)
- Complete searchable, direction-filterable (`All Directions`, `INBOUND`, `OUTBOUND`) paginated log of all bot and subscriber messages with delivery status (`DELIVERED`, `READ`, `FAILED`) and timestamps.

![Message History](docs/screenshots/messages.png)

#### 7. Files & Documents (`/files`)
- Upload and send PDFs, images, audio/songs, videos, or any file (up to 50 MB) by selecting a connected subscriber or entering a Chat ID / Phone, plus a full **File & Media Transfer Log**.

![Files & Documents](docs/screenshots/files.png)

---

### System

#### 8. Integrations (`/integrations` — Admin & Owner)
- Connect external apps (such as **ResumeForge**, CI/CD pipelines, or webhooks) using `tg_live_...` API keys.
- **Features:** SHA-256 hashed + AES-256-GCM encrypted key vault, Show/Hide/Copy/Delete keys, automatic destination subscriber resolution, `idempotencyKey` duplicate prevention, structured JSON metadata formatting, base64/URL PDF attachments, and a built-in **Test External Integration Live** panel.

![Integrations](docs/screenshots/integrations.png)

#### 9. Audit Logs (`/audit-logs` — Admin & Owner)
- Immutable paginated security & compliance telemetry covering user logins (`USER_LOGIN`), profile updates (`UPDATE_PROFILE`), integration key lifecycle (`CREATE_INTEGRATION_KEY`, `DELETE_INTEGRATION_KEY`), external deliveries (`EXTERNAL_INTEGRATION_DELIVERY`), and bot configuration changes.

![Audit Logs](docs/screenshots/audit-logs.png)

#### 10. Settings (`/settings`)
- Update **Account Profile (Name & Email)**, **Company / Workspace Name**, **Change My Password**, and manage **Team Users & Logins** (`OWNER`, `ADMIN`, `AGENT`).

![Settings](docs/screenshots/settings.png)

#### 11. Bot Configuration (`/config` — Owner Only)
- **AES-256-GCM Encrypted Vault:** Store your `@BotFather` token and webhook secret token encrypted at rest, with live connection status (`Test Connection (getMe)`), `Poll Updates (Local Dev)`, and one-click `Register Webhook`, `Sync Bot Commands (/start, /help)`, `Check Webhook Status`, and `Delete Webhook`.

![Bot Configuration](docs/screenshots/config.png)

---

### Unified Sign-In & Voice Assistant

- **Unified Sign-In (`/login`):** Role-based authentication (`OWNER`, `ADMIN`, `AGENT`) using `httpOnly` JWT cookies and `bcryptjs` password hashing.
- **Voice-Enabled Telegram Portal Assistant:** Floating `?` widget on every page with **Web Speech API Microphone (`Mic`)** support to ask about any portal page, send messages to subscribers by voice or text (e.g. `"Send message to Sai hai hello"`), or update portal email and password.

![Unified Sign-In](docs/screenshots/login.png)

---

## Tech Stack

- **Framework:** Next.js 14 (App Router) + React 18 + TypeScript
- **Styling:** Tailwind CSS + Telegram Design System (`Inter` font)
- **Database & ORM:** Prisma ORM (SQLite / PostgreSQL)
- **Security:** `AES-256-GCM` encryption, `JWT` (`httpOnly` cookies), `bcryptjs`, `zod` validation
- **Testing:** Vitest (`tests/telegram.test.ts` + `tests/whatsapp.test.ts`)

---

## Quick Start

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and set your secrets:
```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="your-jwt-secret"
JWT_REFRESH_SECRET="your-refresh-secret"
ENCRYPTION_KEY="0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
NEXT_PUBLIC_APP_URL="http://localhost:4000"
```

### 3. Initialize Database & Seed Demo Data
```bash
npx prisma db push
npx prisma generate
node prisma/seed.js
```

### 4. Run Development Server
```bash
npm run dev
```
Open **`http://localhost:4000`** in your browser.

### 5. Run Tests
```bash
npx vitest run
```

---

## External Integration API Example

```bash
curl -X POST http://localhost:4000/api/integrations/notify \
  -H "Authorization: Bearer tg_live_YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "idempotencyKey": "job-app-2026-001",
    "source": "ResumeForge",
    "title": "Application Submitted",
    "message": "Applied successfully with tailored resume.",
    "metadata": {
      "Company": "Acme Corp",
      "Role": "Senior Software Engineer",
      "Status": "Submitted"
    },
    "fileName": "resume.pdf",
    "documentBase64": "<base64-encoded-pdf>"
  }'
```

---

## Demo Logins (Seeded)
- **Owner:** `owner@company.com` / `password123`
- **Admin:** `admin@company.com` / `password123`
- **Agent:** `agent@company.com` / `password123`
