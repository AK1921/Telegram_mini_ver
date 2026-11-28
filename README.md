# Telegram Management Portal (`Telegram_mini_ver`)

A full-stack, production-ready **Telegram Bot Management Portal** built with **Next.js 14 (App Router)**, **TypeScript**, **Prisma ORM**, and **Tailwind CSS**, powered by the **100% Free-for-Lifetime Official Telegram Bot HTTP API** (plus a Mock Simulator mode for offline development).

---

## Visual Overview

![Telegram Portal UI Overview](docs/images/ui-overview.svg)

---

## Architecture

![System Architecture](docs/images/architecture.svg)

---

## Key Features

### 1. Real-Time Shared Inbox (`/inbox`)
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

### 2. Subscribers & Contacts (`/contacts`)
- **Country Prefix + Phone Number Management:** Organize subscribers with phone numbers, Telegram `chat_id`, `@username`, and groups, with 1-click **Invite Links** (`t.me/<bot>?start=link_<id>`).
- **Bulk Multi-Select Actions:** Select multiple subscribers via checkboxes to **send one PDF, image, or message to all selected users at once**, or bulk delete.
- **Inline Slide-Over Chat Drawer:** Chat directly inside Subscribers with full Reply/React/Edit/Forward/Delete actions plus **Voice & Video Call** room support (`/call/[roomId]`).

### 3. Dynamic Canvas Chatbot Builder (`/chatbot`)
- **5 Ready-to-Use Templates:**
  1. `Welcome Flow (/start)`
  2. `Keyword Auto-Reply`
  3. `Button Menu Flow`
  4. `Lead Capture Flow` (`Name -> Phone -> City -> Save`)
  5. `Fallback Flow`
- **Trigger → Condition → Action Nodes:** Configure `Send Text`, `Send PDF`, `Send Buttons`, `Save Answer`, and `Forward to Admin`.
- **Test in Telegram & Save Flow:** Dispatch live test messages to your connected Telegram account and publish flows directly to the bot engine.

### 4. Broadcast Campaigns (`/campaigns`)
- Launch unlimited free Telegram broadcast campaigns with text and optional PDF/document URLs to all opted-in subscribers or specific groups, immediately or scheduled.

### 5. Dashboard, Message History & Files (`/dashboard`, `/messages`, `/files`)
- **Dashboard:** Primary KPIs (`Total Sent`, `Delivered`, `Read`, `Failed`), Telegram operational summary (`Subscribers`, `Files & Media Sent`, `Published Flows`), 4-stage **Stepped Delivery Funnel**, and paginated **Recent Message Log**.
- **Message History:** Searchable, direction-filterable (`INBOUND`/`OUTBOUND`) paginated log.
- **Files & Documents:** Upload and send any file/PDF/media by subscriber dropdown, plus full transfer log.

### 6. External Integrations API (`/integrations` & `POST /api/integrations/notify`)
- Connect external apps (such as **ResumeForge**, CI/CD pipelines, or webhooks) using `tg_live_...` API keys.
- **Features:** SHA-256 hashed + AES-256-GCM encrypted key vault, Show/Copy/Regenerate/Delete keys, automatic destination subscriber resolution, `idempotencyKey` duplicate prevention, structured JSON metadata formatting, base64/URL PDF attachments, and a built-in **Live Tester**.

### 7. Voice-Enabled Telegram Portal Assistant
- Floating assistant widget on every page with **Web Speech API Microphone (`Mic`)** support:
  - Ask about any portal page for a detailed feature breakdown.
  - Send messages to subscribers by voice or text (e.g. `"Send message to Sai hai hello"`).
  - Update portal email and password directly inside the assistant.

### 8. Security, RBAC, Settings & Bot Configuration (`/settings`, `/config`, `/audit-logs`)
- **Unified Login & RBAC:** `OWNER`, `ADMIN`, and `AGENT` roles enforced via `httpOnly` JWT cookies and `bcryptjs` password hashing.
- **AES-256-GCM Encrypted Vault:** BotFather token and webhook secret encrypted at rest.
- **Portal Settings:** Update Account Profile (Name & Email), Company Name, change passwords, and manage team logins.
- **Audit Logs:** Paginated security & activity telemetry.

---

## Tech Stack

- **Framework:** Next.js 14 (App Router) + React 18 + TypeScript
- **Styling:** Tailwind CSS + Telegram Design System (`#0088cc`, `Inter` font)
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
