<div align="center">
  <img src="./apps/web/public/images/icon.png" alt="Khetrio Logo" width="96" height="96" />

  <h1>Khetrio</h1>
  <p><strong>Machinery when your farm needs it.</strong></p>
  <p>
    India’s farm operations and agricultural machinery sharing network—connecting farmers with nearby verified equipment owners across Web and Android with regional voice search, live GPS radar maps, transparent all-in pricing, and end-to-end rental coordination.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Web-Next.js_15_%2B_Tailwind-103927?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
    <img src="https://img.shields.io/badge/Mobile-Expo_53_%2B_React_Native-1F5C3F?style=for-the-badge&logo=expo&logoColor=white" alt="Expo React Native" />
    <img src="https://img.shields.io/badge/Backend-Supabase_PostgreSQL_%2B_PostGIS-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Language-TypeScript_5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/i18n-EN_%7C_%E0%A4%B9%E0%A4%BF%E0%A4%82_%7C_%E0%A4%AE%E0%A4%B0_%7C_%E0%AA%97%E0%AB%81%E0%AA%9C-D48B22?style=for-the-badge" alt="Multilingual" />
  </p>
</div>

---

## Overview

Smallholder farmers frequently face delays during peak sowing, tillage, spraying, and harvesting windows because owning specialized tractors and implements is capital-intensive, while local machinery sits idle between jobs.

**Khetrio** bridges both sides in a single, multilingual marketplace:

- **For Farmers** — Discover nearby machinery by farming operation or spoken voice query, compare transparent hourly/acre rates with delivery fees upfront, inspect real machine photos and work videos, and send confirmed booking requests with QR rental passes.
- **For Equipment Owners** — List tractors, rotavators, harvesters, seed drills, sprayers, and laser levelers with unlimited photos & demonstration videos, manage incoming booking requests, prevent double-bookings automatically, and track fleet earnings & utilization analytics.

---

## Key Features

| Area | Capabilities |
| :--- | :--- |
| **Multilingual & Voice Discovery** | Natural-language and regional voice search supporting **English**, **Hindi (हिन्दी)**, **Marathi (मराठी)**, and **Gujarati (ગુજરાતી)**—converting spoken queries into editable operation, crop, and location filters. |
| **Interactive Pan-India GPS Radar Map** | Live GPS pinpointing with radius selection (`10 km` – `100 km`), always-visible map canvas even when zooming out to discover hubs across India, interactive price pins, and Street / Satellite view toggle. |
| **Photo & Video Equipment Galleries** | High-resolution farm machinery imagery on every listing, swipeable/lightbox detail galleries, direct **Watch Video** quick-play right from product cards, and unlimited multi-photo & video uploads (device upload + direct MP4/YouTube URLs) for owners. |
| **Smart Recommendations & Comparison** | FarmWork operation finder (`Ploughing`, `Rotavation`, `Sowing`, `Spraying`, `Harvesting`, `Haulage`, `Leveling`), budget-aware fair-rate indicators, side-by-side machine comparison, and transparent all-in rental cost estimation. |
| **End-to-End Rental Lifecycle** | Double-booking prevention via PostgreSQL `btree_gist` exclusion constraints, booking state machine (`requested` → `accepted` → `in_progress` → `completed`), digital QR Rental Pass, saved favorites, and offline-resilient booking drafts. |
| **Dedicated Owner Hub & Analytics** | Instant Farmer ↔ Owner role switching, fleet management, incoming request triage, and real-time **Earnings & Equipment Utilization Analytics** across machines. |
| **Modern Auth & Onboarding** | Google OAuth (Web & Android deep-link PKCE), Phone OTP & Email login, country-code phone picker (`+91` default) with one-tap "Same as WhatsApp number" sync, and automatic post-onboarding dashboard redirect. |

---

## Architecture & Monorepo Structure

Khetrio is structured as a unified TypeScript monorepo sharing business logic, validation schemas, pricing calculations, i18n dictionaries, media resolution, and design tokens across both Web and Android.

```text
khetrio/
├── apps/
│   ├── web/                          # Next.js 15 (App Router) + Tailwind CSS web app
│   │   ├── public/images/            # Brand icons, hero imagery & fallback machinery photos
│   │   └── src/
│   │       ├── app/                  # Home, Explore, Equipment Detail, Bookings, Saved,
│   │       │                         # Owner Hub (Fleet + Analytics), Coordinator, Admin, APK Download
│   │       ├── components/           # AppShell, VillageRadarMap, EquipmentMediaGallery,
│   │       │                         # VoiceDiscoveryBar, RentalPassQr, SaveEquipmentButton
│   │       └── lib/                  # Supabase SSR/browser clients, media uploaders, offline drafts
│   └── mobile/                       # Expo 53 + Expo Router Android-first mobile app
│       ├── app/
│       │   ├── (tabs)/               # Home, Find (Map & Voice), Bookings, Saved, Profile/Owner Hub
│       │   ├── equipment/[id].tsx    # Product details with inline Photo & Video gallery
│       │   ├── book/[equipmentId].tsx# Transparent pricing & booking submission flow
│       │   ├── owner-equipment.tsx   # Fleet editor with unlimited photo & video uploader
│       │   └── owner-bookings.tsx    # Owner booking approvals & earnings analytics
│       ├── assets/images/            # App icon, adaptive icon, splash screen & machinery assets
│       └── src/                      # AuthContext, NearbyMachineryMap, MobileEquipmentMedia,
│                                     # MobileMediaPickerButton, CountryCodePhoneInput, geo/cache
├── packages/
│   ├── shared/                       # Shared domain types, Zod schemas, pricing engine, i18n (4 langs),
│   │   └── src/                      # voice parser, media resolver, owner analytics, booking FSM
│   └── ui-tokens/                    # Harvest Forest & Gold design palette, typography & spacing
├── supabase/
│   ├── migrations/                   # 14 incremental SQL migrations (PostGIS, RLS, RPCs, Storage)
│   ├── tests/                        # Database & RLS invariant verification SQL suite
│   └── seed.sql                      # Multi-region Indian agricultural machinery seed data
├── docs/                             # Product & engineering documentation (PRD, Architecture, DB, UX)
├── .github/workflows/
│   └── build-android-apk.yml         # Automated Android Release APK build & GitHub Release pipeline
├── .env.example                      # Environment variable template
├── CLAUDE.md                         # Engineering guidelines & domain invariants
└── package.json                      # Workspace scripts & monorepo configuration
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Web Frontend** | Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS, Lucide Icons, Leaflet (Carto / Esri Satellite) |
| **Mobile App** | Expo SDK 53, React Native 0.79, Expo Router, `expo-speech-recognition`, `expo-location`, `expo-auth-session`, `react-native-webview` |
| **Backend & Database** | Supabase PostgreSQL 15+, PostGIS (`ST_DWithin` nearby search), `btree_gist` slot locking, Row Level Security (RLS), Supabase Auth & Storage |
| **Shared Core** | `@khetrio/shared` (domain models, pricing in integer paise, i18n, voice parser, media helpers) & `@khetrio/ui-tokens` |
| **CI / Release** | GitHub Actions (`build-android-apk.yml`) with Expo Prebuild, Gradle caching, Maven Central GCS mirror, and automated `khetrio.apk` GitHub Releases |

---

## Getting Started

### Prerequisites

- **Node.js** `>= 22.0.0`
- **pnpm** `10.x` (or `npm`)
- A **Supabase** project (free tier works out of the box)

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/PalDPathak404/khetrio.git
cd khetrio
pnpm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` inside `apps/web/` and `.env` inside `apps/mobile/`:

```env
# Web (apps/web/.env.local)
NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-supabase-anon-key>
NEXT_PUBLIC_ANDROID_APK_URL=https://github.com/<owner>/<repo>/releases/latest/download/khetrio.apk

# Mobile (apps/mobile/.env)
EXPO_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<your-supabase-anon-key>
```

### 3. Set Up the Supabase Database & Storage

Run the SQL migrations in `supabase/migrations/` in chronological order (`0001` through `0014`) via the Supabase CLI (`supabase db push`) or the **Supabase SQL Editor**:

1. `202612100001_extensions_and_types.sql` — PostGIS, `btree_gist`, and domain enums
2. `202612100002_core_tables.sql` — Profiles, equipment, media, availability blocks, bookings, reviews
3. `202612100003_rls_and_security.sql` — Row Level Security policies & private contact gating
4. `202612100004_booking_rpcs.sql` — Geospatial search & booking lifecycle RPCs
5. `202612100005` – `202612100012` — Slot conflict guards, trust verification, saved equipment, notifications, public browse & Marathi language support
6. `202612100013_pan_india_seed_equipment.sql` — Pan-India machinery hubs & sample listings
7. `202612100014_equipment_media_gallery.sql` — Unlimited photo & video gallery columns + public `equipment-photos` Storage bucket policies

### 4. Run Locally

```bash
# Start Web App (http://localhost:3000)
npm run dev

# Typecheck all workspaces
npm run typecheck

# Lint Web App
npm run lint

# Build production Web bundle
npm run build
```

To run the **Mobile App** locally with Expo:

```bash
cd apps/mobile
npx expo start
```

---

## Android APK Builds & Authentication Setup

### Automated APK Releases (GitHub Actions)

Every push to `main` touching `apps/mobile/**` or `packages/**` (or manual dispatch from the **Actions** tab) runs `.github/workflows/build-android-apk.yml`, which executes Expo Prebuild, compiles the Android release APK (`com.paldpathak404.khetrio`), and publishes `khetrio.apk` directly to **GitHub Releases**.

Required GitHub Repository Secrets:
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

### Supabase Auth Redirect URLs

In **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**, register:
- `http://localhost:3000/auth/callback` (local web)
- `https://<your-production-domain>/auth/callback` (production web)
- `khetrio://auth/callback` (Android app deep link)

---

## Documentation

Detailed product strategy, database architecture, and UX specifications live in [`docs/`](./docs/):

- [Product Requirements Document (PRD)](./docs/PRD.md)
- [Product Strategy](./docs/PRODUCT_STRATEGY.md)
- [Technical Architecture](./docs/ARCHITECTURE.md)
- [Database Schema & RLS](./docs/DATABASE.md)
- [User Flows](./docs/USER_FLOWS.md)
- [Design System](./docs/DESIGN_SYSTEM.md)
- [Competitive Analysis](./docs/COMPETITIVE_ANALYSIS.md)
- [MVP Scope & Roadmap](./docs/MVP_SCOPE.md)
- [Demo Strategy](./docs/DEMO_STRATEGY.md)
- [Engineering Context & Rules (`CLAUDE.md`)](./CLAUDE.md)
