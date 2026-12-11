# Khetrio System Architecture

## 1. Architectural Philosophy

Khetrio is designed for a **solo developer** delivering two first-class clients—a **Next.js web application** and an **Expo React Native Android application**—backed by a single managed **Supabase** platform.

Core engineering tenets:
- **Zero-trust client**: Never trust frontend-only booking, pricing, or authorization checks. Critical invariants live in PostgreSQL constraints, RLS policies, and `SECURITY DEFINER` RPCs.
- **Shared domain, native UI**: Business rules, Zod schemas, pricing calculators, state machine transitions, and i18n dictionaries live in `packages/shared`. UI components remain platform-native (web Tailwind/Next.js vs React Native/Expo) so neither platform suffers compromises.
- **Lean solo-dev stack**: Use Supabase PostgREST, RPCs, Realtime, Storage, and Edge Functions directly—avoiding extra GraphQL gateways, custom Express servers, or heavy sync frameworks.
- **Honest resilience**: Support offline draft queuing and cached listings cleanly without promising complex multi-master conflict resolution.

---

## 2. Monorepo Structure (`pnpm` Workspace)

```text
khetrio/
├── apps/
│   ├── web/                    # Next.js (App Router, TypeScript, Tailwind CSS)
│   │   ├── src/app/            # App Router routes (farmer, owner, coordinator, admin)
│   │   ├── src/components/     # Web-specific UI components (accessible, responsive)
│   │   └── src/lib/            # Supabase SSR/browser clients, offline draft storage
│   └── mobile/                 # Expo React Native (TypeScript, Android-first)
│       ├── app/                # Expo Router screens
│       ├── src/components/     # Native UI components (>=48dp touch targets)
│       └── src/offline/        # SQLite/AsyncStorage draft queue & cached listings
├── packages/
│   ├── shared/                 # Pure TypeScript shared across web, mobile, and edge
│   │   ├── src/types/          # Domain types & Supabase generated DB types
│   │   ├── src/schemas/        # Zod validation schemas (bookings, equipment, plots)
│   │   ├── src/pricing/        # Deterministic All-In Price & cluster split calculators
│   │   ├── src/state-machine/  # Booking lifecycle transitions & SLA helpers
│   │   └── src/i18n/           # Gujarati (gu), Hindi (hi), English (en) translation keys
│   └── ui-tokens/              # Design tokens (colors, spacing, typography scales)
├── supabase/
│   ├── migrations/             # Ordered SQL migrations (PostGIS, tables, RLS, RPCs)
│   ├── functions/              # Supabase Edge Functions (notifications, voice, webhooks)
│   └── seed.sql                # Realistic Gujarat demo & test seed data
├── pnpm-workspace.yaml
├── package.json
└── tsconfig.base.json
```

---

## 3. Web & Mobile Separation

| Layer | Web (`apps/web`) | Mobile (`apps/mobile`) | Shared (`packages/shared`) |
|---|---|---|---|
| **Framework** | Next.js 15+ (App Router), React, TypeScript | Expo SDK (Managed), React Native, Expo Router | Pure TypeScript (zero DOM/RN dependencies) |
| **Styling** | Tailwind CSS + `ui-tokens` | NativeWind or StyleSheet + `ui-tokens` | Color/spacing/typography constants |
| **Auth** | `@supabase/ssr` (cookie-backed sessions) | `@supabase/supabase-js` + `expo-secure-store` | Auth role types & phone validation |
| **Data Fetching** | TanStack Query + Server Components where appropriate | TanStack Query + persistent offline cache | Query keys, DTOs, Zod parsers |
| **Maps / Geo** | Leaflet / MapLibre GL (lightweight, low-bandwidth) | `react-native-maps` / coordinate pin picker + village selector | Haversine distance & radius helpers |
| **Voice I/O** | Web Speech API / MediaRecorder upload | `expo-av` recording + `expo-speech` TTS | Operation intent keyword mapper (`gu`/`hi`/`en`) |
| **Offline Support** | IndexedDB / localStorage draft queue + SW shell | `expo-sqlite` / AsyncStorage draft queue + NetInfo | Draft schema & sync payload validator |

---

## 4. Backend Boundaries & Security Model

### 4.1 Supabase Services
- **PostgreSQL 15+ with PostGIS & `btree_gist`**:
  - Source of truth for all relational, geospatial, and transactional state.
  - Region: `ap-south-1` (Mumbai) for low latency in Gujarat and India data residency.
- **Supabase Auth**:
  - Phone OTP (primary for farmers/owners) and email/password (optional for admin/demo).
- **Supabase Storage**:
  - `equipment-photos` bucket (public-read for active listings, owner-write via RLS).
  - `voice-notes` bucket (private; signed URLs scoped strictly to booking farmer & owner).
  - `kyc-documents` bucket (private; owner-upload and admin-read only).
- **Supabase Realtime**:
  - Postgres Changes subscriptions on `bookings` and `equipment_availability` for live **Availability Pulse** and booking status updates.
- **Supabase Edge Functions (Deno)**:
  - Used only where external secrets or third-party HTTP calls are required:
    1. Dispatching SMS/WhatsApp fallback notifications when a booking is requested/accepted/cancelled.
    2. Voice-note transcription/intent extraction proxy (if external ASR API is enabled).
    3. Payment/escrow webhook verification (when live gateway is integrated in Phase 2+).

### 4.2 Authoritative Server-Side Enforcement
1. **Transactional Booking Acceptance (`accept_booking` RPC)**:
   - Runs inside a single PostgreSQL transaction with `SELECT ... FOR UPDATE` on the booking and equipment row.
   - Verifies `auth.uid()` is the equipment owner, booking is `pending` and not expired, and no blackout window overlaps.
   - Updates status to `accepted`; PostgreSQL's `EXCLUDE USING gist` constraint guarantees two concurrent acceptances for overlapping `tstzrange` windows cannot both succeed.
2. **Contact Privacy Gate**:
   - Phone numbers and WhatsApp numbers live in `private_contacts`, **not** in `profiles`.
   - RLS allows reading another user's `private_contacts` row **only if** an active `bookings` row exists between `auth.uid()` and that user with status in `('accepted', 'confirmed', 'in_progress', 'completed')`.
3. **Immutable Price Snapshots**:
   - On booking creation, a server RPC computes `all_in_price_paise` and `price_breakdown` from the equipment's current rate card and plot distance, storing it on `bookings` so subsequent rate edits cannot mutate existing requests.

---

## 5. Offline-First & Low-Connectivity Strategy

Rural Gujarat networks frequently drop between 2G and 4G. Khetrio handles this pragmatically:
1. **Cached Discovery**: Last successful village/radius search results are persisted locally with a clear *"Last updated X mins ago"* timestamp—never disguised as live availability.
2. **Offline Booking Drafts**: If a farmer taps "Request Booking" while offline, the payload is saved locally as `draft_offline` with an explicit amber status banner.
3. **Reconnect Sync**: When connectivity returns, the client re-fetches live availability for that slot, warns if the slot was taken in the meantime (offering Nearby Alternatives), or submits the `pending` request to Supabase.
4. **SMS / Call Fallback**: Critical state changes (new request, acceptance, <24h cancellation) trigger an SMS/WhatsApp alert so owners and farmers do not miss updates when data is off.

---

## 6. Voice-Assisted Discovery Pipeline

- **MVP (Low-Cost / Deterministic)**:
  1. Farmer taps large microphone button and speaks in Gujarati, Hindi, or English (e.g., *"રાજકોટ પાસે રોટાવેટર જોઈએ"*).
  2. Client captures audio or uses OS/Web Speech-to-Text (`gu-IN`, `hi-IN`, `en-IN`).
  3. Shared deterministic intent parser (`packages/shared/src/voice`) maps crop/operation keywords (*rotavator/રોટાવેટર*, *plough/હળ*, *thresher/થ્રેશર*) + village/radius into structured search filters.
  4. **Mandatory Visual Fallback**: Parsed filters appear as large editable chips alongside visual operation icons, so if dialect STT mishears a word, the farmer taps once to correct.
- **Voice Notes on Bookings**: Audio notes (`voice-notes` bucket) are stored raw and playable directly by the owner—requiring zero brittle ASR accuracy for field directions.

---

## 7. Integrations & Real vs. Simulated Boundaries

| Integration | MVP / Phase 1 | Phase 2+ Production |
|---|---|---|
| **Database, Auth, PostGIS, Realtime, Storage** | **Real** (Supabase `ap-south-1`) | **Real** (Supabase Pro / dedicated compute) |
| **SMS / WhatsApp Alerts** | **Simulated / Dev Log** in demo; optional MSG91/Twilio sandbox | **Real** (MSG91 / Gupshup WhatsApp Business API) |
| **Payments / Escrow** | **Recorded Settlement** (Cash / Direct UPI reference logged) | **Real** (Razorpay Route / PhonePe PG escrow) |
| **Voice STT / TTS** | **Real OS/Web Speech** + keyword intent mapper + raw audio notes | **Enhanced** (Bhashini / Indic-tuned ASR for Kathiyawadi Gujarati) |

---

## 8. Deployment & Scalability

- **Web**: Vercel (automatic preview deploys per PR, edge caching for static assets, Mumbai/India-adjacent serverless region).
- **Mobile**: Expo Application Services (EAS Build) producing signed Android `.aab` / `.apk` artifacts; OTA JS updates via `eas update` for rapid bug fixes.
- **Database Scaling**: PostGIS GIST index on `equipment.location`, B-tree + GIST exclusion index on `bookings(equipment_id, time_range)`, and connection pooling via Supabase Supavisor. Easily handles 10,000+ concurrent farmers and 1,000+ bookings/day within managed Supabase tiers.
