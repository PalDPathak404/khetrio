# Khetrio MVP Scope & Solo-Developer Plan

## 1. Guiding Constraint: Solo Developer Feasibility

Khetrio is built by **one solo developer** across Next.js, Expo React Native, and Supabase. Scope discipline is critical: ship a **rock-solid, trustworthy core booking loop** before layering secondary coordination or payment-gateway complexity.

---

## 2. Prioritized MVP (Phase 1: Core Certainty Loop)

| Module | What Is In MVP | Why It Is Essential |
|---|---|---|
| **Monorepo & Shared Core** | `pnpm` workspace (`apps/web`, `apps/mobile`, `packages/shared`, `supabase/`) | Single source of truth for types, Zod schemas, pricing math, and i18n |
| **Auth & Profiles** | Phone OTP auth, role selection (`farmer`, `owner`, `coordinator`, `admin`), `private_contacts` RLS | Enforces contact privacy until booking acceptance |
| **Plot & Equipment Setup** | GPS/village plot registration; equipment listing with real photos, condition grade, maintenance history, and all-in rate card | Required for PostGIS discovery and upfront pricing |
| **PostGIS Discovery & Pulse** | `ST_DWithin` radius search, category/date filters, Availability Pulse, Nearby Alternatives | Core discovery with real-time slot accuracy |
| **Transactional Booking** | `create_booking_request` RPC (price snapshot) + `accept_booking` RPC (`EXCLUDE USING gist` overlap lock) + 2h SLA expiry | Core differentiator: zero double-booking, zero hidden pricing |
| **Trust & Reliability Basics** | `trust_verifications` admin approval, bilateral post-job reviews, `reliability_ledger` view | Builds verifiable owner accountability |
| **Multilingual & Voice Assist** | Full `gu` / `hi` / `en` UI + OS/Web voice-to-intent search with visual fallback + booking voice notes | Required for rural Gujarat accessibility |
| **Offline Draft Queue** | Local draft persistence (`draft_offline`) + cached last search + reconnect sync | Ensures usability in intermittent 2G/3G fields |
| **States & Polish** | Loading, Error, Empty, Success, and Offline states on every screen; ≥48dp touch targets | Production reliability and UX craft |

---

## 3. Phase 2 (Post-Pilot Validation Features)

These capabilities are architected in the schema now so they slot in cleanly, but are **not** required to validate the first 50 bookings:

1. **KhetCluster (Field Validation Pilot)**:
   - Coordinator dashboard for compatible village needs, individual farmer consent flow, and shared mobilization cost split.
   - *Gate*: Validate willingness-to-share with 5–10 manual/semi-assisted village clusters first.
2. **Rescue Booking Automation**:
   - One-tap priority replacement workflow for `<24h` owner cancellations and breakdown reports.
3. **Village Access (Assisted Booking Mode)**:
   - Dedicated helper flow with explicit verbal/voice consent attachment.
4. **FarmWork Finder**:
   - Operator and seasonal agricultural labor job board.
5. **Live SMS/WhatsApp & Regulated Escrow**:
   - Production MSG91/Gupshup templates and Razorpay/PhonePe escrow once transaction volume justifies compliance/KYC overhead.

---

## 4. Explicit Exclusions (Out of Scope)

- iOS native app (Android-first for rural Gujarat; web covers desktop/iOS browsers).
- Equipment financing, credit underwriting, or crop/machinery insurance.
- Government subsidy application automation (SMAM/CHC portals).
- IoT hardware telemetry (GPS trackers, fuel sensors, OBD-II).
- Dynamic ML pricing or yield-prediction models.
- White-label OEM/dealer portals.
- Languages beyond Gujarati, Hindi, and English in Phase 1.

---

## 5. Solo-Developer Build Sequence (10–12 Weeks Estimate)

1. **Weeks 1–2**: `pnpm` monorepo setup, `packages/shared`, `supabase/migrations` (PostGIS, `EXCLUDE USING gist`, RLS, RPCs, `seed.sql`).
2. **Weeks 3–4**: Auth, Profiles, Plots, Equipment CRUD, and Trust Verification admin flow (Web + Mobile).
3. **Weeks 5–6**: PostGIS Discovery, Availability Pulse, All-In Price Breakdown, and `create_booking_request` / `accept_booking` end-to-end.
4. **Weeks 7–8**: Multilingual (`gu`/`hi`/`en`), Voice Search + Voice Notes, Offline Draft Queue, and Bilateral Reviews / Reliability Ledger.
5. **Weeks 9–10**: Rescue Booking trigger, KhetCluster prototype (if time-boxed for demo/pilot), accessibility audit, concurrency/RLS tests, and staging deployment.
