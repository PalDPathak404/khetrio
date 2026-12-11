# Khetrio Demo & Hackathon Presentation Strategy

## 1. Demonstration Goal

Prove **transactional certainty, transparent all-in pricing, privacy enforcement, and rural usability** across both Next.js Web and Expo Android—while remaining 100% honest about what is live in PostgreSQL/Supabase versus what is simulated for the demo.

---

## 2. Real vs. Simulated Matrix (Strict Honesty)

| Capability | Demo Status | Details |
|---|---|---|
| **PostGIS Radius Search & Distance** | **REAL** | Live `ST_DWithin` / `ST_Distance` queries on seeded Gujarat coordinates |
| **DB-Enforced Overlap Locking** | **REAL** | Live PostgreSQL `EXCLUDE USING gist` + `accept_booking` RPC conflict test |
| **Contact Privacy Until Acceptance** | **REAL** | Live `private_contacts` RLS policy verified before and after acceptance |
| **All-In Price Snapshot** | **REAL** | Deterministic calculation in `packages/shared` + stored in `bookings` |
| **Multilingual UI (`gu` / `hi` / `en`)** | **REAL** | Live language toggle across web and mobile |
| **Offline Booking Draft & Reconnect Sync** | **REAL** | Airplane-mode / offline toggle saves draft locally and syncs on reconnect |
| **Voice Search & Audio Notes** | **REAL (OS/Web)** | Live audio recording + keyword intent parsing with visual chip fallback |
| **SMS / WhatsApp Alerts** | **SIMULATED** | Logged in an in-app Notification Outbox / Edge Function console |
| **Payment Escrow Gateway** | **SIMULATED** | Recorded settlement state (`escrow_held` / `cash_settled`) without live Razorpay charges |
| **KhetCluster & Rescue Booking** | **PROTOTYPE** | Functional UI + DB records clearly labeled as *"Pilot / Proposed Workflow"* |

---

## 3. Seeded Gujarat Sample Data (`supabase/seed.sql`)

### Region: Rajkot & Gondal Belt, Gujarat
- **Villages**: Shapar (`22.1489, 70.7931`), Ribda (`22.1180, 70.7950`), Lodhika (`22.1260, 70.6330`), Gondal (`21.9619, 70.7923`).
- **Demo Personas**:
  1. **Rameshbhai Patel (Farmer — Seeker)**: 2.5-acre cotton & groundnut plot in Ribda. Prefers Gujarati UI.
  2. **Harshadbhai Jadeja (Owner — Provider)**: Verified owner in Shapar (4.2 km away) with a **Mahindra 575 DI + 6ft Rotavator** (`₹950/hr`, `₹25/km` mobilization, operator included, diesel included, Reliability Ledger: `96% completed · 4.8 ★`).
  3. **Kishorbhai Parmar (Backup Owner — Rescue)**: Verified owner in Lodhika (9.8 km away) with a **Swaraj 744 FE + 6ft Rotavator** (`₹1,000/hr`, available for Rescue demo).
  4. **Bharatbhai Savaliya (Village Coordinator)**: Facilitates Village Access and KhetCluster demo in Ribda.

---

## 4. End-to-End Demo Script (6–7 Minutes)

1. **Hook & Problem (45s)**: Show why generic directories fail smallholders (hidden diesel/transport fees, no-shows, English-only).
2. **Farmer Discovery in Gujarati + Voice (90s — Mobile)**:
   - Rameshbhai switches to **ગુજરાતી**, taps Voice Search, says *"રોટાવેટર"* (or taps Rotavator icon).
   - Sees Harshadbhai's tractor 4.2 km away with **Availability Pulse**, **Reliability Ledger (96%)**, and **All-In Price Breakdown** (`₹950 base + ₹210 round-trip mobilization = ₹1,160`).
   - Show that Harshadbhai's phone number is **masked** (`+91 98XXX XX210`) by RLS.
3. **Offline Resilience (45s — Mobile)**:
   - Toggle Airplane Mode → draft a booking → show amber Offline Banner (`Draft saved locally`) → reconnect → draft syncs to `pending`.
4. **Owner Acceptance & Overlap Protection (90s — Web Dashboard)**:
   - Harshadbhai views the request on Next.js Web (farmer phone still masked).
   - Clicks **Accept** → `accept_booking` RPC locks the `tstzrange` slot → both phones unlock via RLS.
   - *Bonus Proof*: Trigger a second competing request for the same slot → PostgreSQL `EXCLUDE USING gist` blocks double-booking deterministically.
5. **Rescue Booking & KhetCluster Preview (60s)**:
   - Briefly demonstrate what happens if an owner cancels `<24h` (1-tap **Rescue Booking** finds Kishorbhai 9.8 km away) and show the **KhetCluster** individual-consent proposal screen (explicitly noted as a proposed feature for field validation).

---

## 5. Fallback Demonstration Strategy

If venue Wi-Fi or cellular data fails during the live pitch:
1. Run local Supabase (`supabase start`) + local Next.js (`localhost:3000`) + Expo Android emulator/USB-tethered device pointed at the local machine—zero external internet required for PostGIS, RLS, or Realtime.
2. Keep a pre-recorded 1080p screen capture of the exact 5-step flow as a final emergency backup.
