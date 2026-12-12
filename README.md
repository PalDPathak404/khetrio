<div align="center">
  <img src="./apps/web/public/khetrio-logo.png" alt="Khetrio Logo" width="96" height="96" />

  <h1>Khetrio</h1>
  <p><strong>Machinery when your farm needs it.</strong></p>
  <p>
    A village-level farm operations and agricultural machinery coordination network—connecting smallholder farmers with nearby verified equipment owners across Web and Android with regional voice discovery, live GPS radar maps, transparent all-in pricing, and database-enforced rental certainty.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Web-Next.js_15_%2B_Tailwind-143326?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
    <img src="https://img.shields.io/badge/Mobile-Expo_53_%2B_React_Native-1B4332?style=for-the-badge&logo=expo&logoColor=white" alt="Expo React Native" />
    <img src="https://img.shields.io/badge/Backend-Supabase_PostgreSQL_%2B_PostGIS-1E6B43?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/Language-TypeScript_5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/i18n-EN_%7C_%E0%A4%B9%E0%A4%BF%E0%A4%82_%7C_%E0%A4%AE%E0%A4%B0_%7C_%E0%AA%97%E0%AB%81%E0%AA%9C-C58B2A?style=for-the-badge" alt="Multilingual" />
  </p>
</div>

---

## Overview

Smallholder farmers face critical delays during narrow sowing, tillage, spraying, and harvesting windows—not only because owning specialized machinery is capital-intensive, but because informal hiring lacks **availability certainty, upfront price clarity, and fulfilment accountability**. Meanwhile, local tractors and implements sit idle between jobs.

**Khetrio** bridges both sides as a unified coordination platform:

- **For Farmers (Seekers)** — Discover nearby machinery by farming operation or spoken voice query, inspect genuine equipment photos and work videos, view itemized all-in pricing upfront, and book with database-enforced slot locking and a digital QR Rental Pass.
- **For Equipment Owners (Providers)** — List tractors, rotavators, harvesters, seed drills, sprayers, and laser levelers with multi-photo and video galleries, confirm live availability, eliminate double-bookings automatically, and track fleet earnings and utilization.
- **For Village Coordinators (Proposed — Field Validation)** — Assist low-literacy farmers with booking and explore voluntary **KhetCluster** neighborhood mobilization while preserving individual farmer consent and transparent pricing.

---

## Core Capabilities

| Capability | Description |
| :--- | :--- |
| **Multilingual & Voice Discovery** | Regional UI and voice-assisted search across **English**, **Hindi (हिन्दी)**, **Marathi (मराठी)**, and **Gujarati (ગુજરાતી)**—converting spoken queries into editable operation, category, and location filters. |
| **Interactive GPS Radar Map** | Live PostGIS radius discovery (`10 km` – `100 km`) with interactive price pins, Street / Satellite view toggle, and Availability Pulse freshness indicators. |
| **Photo & Video Equipment Galleries** | Real farm machinery imagery on every listing, swipeable detail galleries, direct video playback from cards, and multi-photo/video management for owners. |
| **All-In Pricing & FarmWork Finder** | Operation-based discovery (`Ploughing`, `Rotavation`, `Sowing`, `Spraying`, `Harvesting`, `Haulage`, `Leveling`) with upfront itemized estimates (base rate, delivery fee, operator, and fuel inclusions) stored as immutable snapshots. |
| **Database-Enforced Booking Lifecycle** | Overlapping active commitments (`accepted`, `in_progress`) are blocked at the PostgreSQL index level via `btree_gist` exclusion constraints, paired with idempotent requests, a canonical state machine, QR Rental Pass, saved listings, and offline-resilient booking drafts. |
| **Trust, Privacy & Moderation** | Private phone, WhatsApp, and UPI details live in `private_contacts` and stay masked by Row-Level Security (RLS) until booking acceptance. Includes admin trust verification, bilateral post-completion reviews, and structured issue reporting. |
| **Owner Hub & Fleet Analytics** | Instant Farmer ↔ Owner role switching, fleet and blackout-window management, incoming request triage, and per-machine earnings & utilization analytics. |

---

## Architecture & Monorepo Structure

Khetrio is organized as a `pnpm` TypeScript monorepo sharing domain types, Zod schemas, integer-paise pricing math, booking state rules, voice intent parsing, i18n dictionaries, and design tokens across both Web and Android—while keeping UI components platform-native.

```text
khetrio/
├── apps/
│   ├── web/                          # Next.js 15 (App Router) + Tailwind CSS web app
│   │   ├── public/                   # Brand logo & static machinery assets
│   │   └── src/
│   │       ├── app/                  # Home, Explore, Equipment Detail, Bookings, Saved,
│   │       │                         # Owner Hub (Fleet & Bookings), Coordinator, Admin, Download
│   │       ├── components/           # AppShell, VillageRadarMap, EquipmentMediaGallery,
│   │       │                         # VoiceDiscoveryBar, RentalPassQr, SaveEquipmentButton
│   │       └── lib/                  # Supabase SSR/browser clients, media uploaders, offline drafts
│   └── mobile/                       # Expo 53 + Expo Router Android-first mobile app
│       ├── app/
│       │   ├── (tabs)/               # Home, Find (Map & Voice), Bookings, Saved, Profile/Owner Hub
│       │   ├── equipment/[id].tsx    # Equipment details with inline photo & video gallery
│       │   ├── book/[id].tsx         # All-in pricing & booking submission flow
│       │   ├── owner-equipment.tsx   # Fleet editor with photo/video upload & pulse confirmation
│       │   └── owner-bookings.tsx    # Owner booking approvals & earnings summary
│       ├── assets/images/            # App icon, adaptive icon, splash screen & machinery assets
│       └── src/                      # AuthContext, NearbyMachineryMap, media, geo & offline cache
├── packages/
│   ├── shared/                       # Domain types, Zod schemas, pricing engine, booking FSM,
│   │   └── src/                      # i18n (en/hi/mr/gu), voice parser, media & analytics helpers
│   └── ui-tokens/                    # Deep Forest Green, Warm Ivory, Sage & Harvest Gold tokens
├── supabase/
│   ├── migrations/                   # 14 incremental SQL migrations (PostGIS, RLS, RPCs, Storage)
│   ├── tests/                        # Database & RLS invariant verification SQL suite
│   └── seed.sql                      # Multi-region agricultural machinery seed data
├── docs/                             # Product, architecture, database, UX & strategy blueprints
├── .github/workflows/
│   └── build-android-apk.yml         # Automated Android Release APK CI & GitHub Release pipeline
└── CLAUDE.md                         # Engineering guidelines & non-negotiable system invariants
```

---

## Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Web Application** | Next.js 15 (App Router), React 19, TypeScript 5, Tailwind CSS, Lucide Icons, Leaflet |
| **Android Application** | Expo SDK 53, React Native 0.79, Expo Router, `expo-speech-recognition`, `expo-location`, `expo-secure-store`, `expo-auth-session` |
| **Database & Backend** | Supabase PostgreSQL 15+, PostGIS (`ST_DWithin` spatial discovery), `btree_gist` exclusion constraints, Row-Level Security (RLS), `SECURITY DEFINER` RPCs, Auth & Storage |
| **Shared Core** | `@khetrio/shared` (strict TypeScript domain contracts, Zod validation, integer-paise pricing, FSM, i18n) & `@khetrio/ui-tokens` |
| **CI / Release** | GitHub Actions (`build-android-apk.yml`) building signed release APKs (`khetrio.apk`) via Expo Prebuild & Gradle |

---

## Database & Security Architecture

Khetrio enforces its core guarantees at the PostgreSQL layer rather than relying on client-side checks:

1. **Non-Overlapping Active Slots**: `bookings` enforces `EXCLUDE USING gist (equipment_id WITH =, time_range WITH &&) WHERE (status IN ('accepted', 'in_progress'))`, allowing multiple `pending` requests to coexist while guaranteeing two accepted commitments for the same machine can never overlap.
2. **Contact Privacy Gate**: Sensitive phone, WhatsApp, and UPI fields are isolated in `private_contacts` and protected by RLS so another user can read them only when a shared booking reaches `accepted`, `in_progress`, or `completed`.
3. **Hardened Transactional RPCs**: Booking creation (`create_booking_request`), atomic acceptance (`accept_booking` with `SELECT ... FOR UPDATE`), and role-checked lifecycle updates (`transition_booking_status`) execute inside `SECURITY DEFINER` PostgreSQL functions with server-computed immutable price snapshots and idempotency keys.
4. **Incremental Schema (`supabase/migrations/0001`–`0014`)**: Covers PostGIS & `btree_gist` setup, core tables, RLS & privilege-escalation triggers, booking RPCs, sequence synchronization, admin moderation, slot conflict guards, trust verification audits, saved equipment & notifications, public browse support, Marathi localization, Pan-India seed hubs, and media gallery storage policies.

---

## Documentation

| Document | Focus |
| :--- | :--- |
| [Product Requirements Document (PRD)](./docs/PRD.md) | User personas, core problems, use cases, functional/non-functional requirements, and acceptance criteria |
| [Product Strategy](./docs/PRODUCT_STRATEGY.md) | Positioning, value proposition, strategic pillars, validation hypotheses, and solo-developer model |
| [Competitive Analysis](./docs/COMPETITIVE_ANALYSIS.md) | Grounded comparison against JFarm Services, Government FARMS, regional comparables, and CEEW research |
| [Technical Architecture](./docs/ARCHITECTURE.md) | Monorepo layout, web/mobile separation, backend security boundaries, voice pipeline, and offline strategy |
| [Database Schema & RLS](./docs/DATABASE.md) | Relational & PostGIS schema, exclusion constraints, transactional RPCs, and RLS policies |
| [User Flows](./docs/USER_FLOWS.md) | End-to-end Farmer, Owner, Coordinator, and Admin workflows including failure and edge states |
| [Design System](./docs/DESIGN_SYSTEM.md) | Brand palette, typography, spacing, responsive layouts, and mobile accessibility standards |
| [MVP Scope](./docs/MVP_SCOPE.md) | Prioritized Phase 1 core loop, Phase 2 post-validation features, and explicit exclusions |
| [Demo Strategy](./docs/DEMO_STRATEGY.md) | Seeded sample data, personas, live walkthrough scenarios, and real vs. simulated boundaries |
| [Engineering Rules (`CLAUDE.md`)](./CLAUDE.md) | Persistent engineering invariants, testing expectations, and Git safety rules |
