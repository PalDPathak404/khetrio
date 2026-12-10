# Khetrio Product Requirements Document (PRD)

## 1. Executive Summary

- **Product**: Khetrio — *Machinery when your farm needs it.*
- **Category**: Village-level farm operations and agricultural machinery coordination network.
- **Initial Market**: Gujarat, India (Gujarati, Hindi, English).
- **Long-Term Market**: Pan-India.
- **Development Team**: Solo developer (lean, high-leverage architecture).
- **Platforms**: First-class Next.js web application and native Expo React Native Android application.
- **Repository**: `https://github.com/PalDPathak404/khetrio.git`

### Core Thesis
Indian smallholder farmers rarely fail to book machinery because they do not know who owns a tractor in their village. They struggle with **fulfilment certainty, transparent all-in pricing, equipment readiness, last-minute cancellations, and coordination across fragmented small plots**. Khetrio is designed as a reliability and coordination layer—not another generic rental directory.

---

## 2. User Personas

### 2.1 Primary: Smallholder Farmer (Seeker)
- **Profile**: Cultivates 1–5 hectares in Gujarat (cotton, groundnut, wheat, cumin, castor). Age 25–55, varying digital and text literacy. Uses an Android smartphone on intermittent 2G/3G/4G connections.
- **Pain Points**:
  - Narrow sowing and harvesting windows; delays directly reduce yield.
  - Owners prioritize larger plots or higher-margin jobs, leaving smallholders uncertain until the last hour.
  - Hidden surcharges (mobilization/transport, operator meals/allowance, extra fuel) appear after work begins.
  - No visibility into equipment condition or owner punctuality before booking.
  - English-only interfaces and complex forms exclude many farmers.
- **Goals**: Know what suitable machinery is genuinely available, see the total all-in cost upfront, book with confidence (or assisted help), and have a fallback if an owner cancels.

### 2.2 Primary: Equipment Owner / Custom Hiring Operator (Provider)
- **Profile**: Owns 1–5 machines (tractor, rotavator, seed drill, thresher, sprayer, laser leveler, harvester). Age 30–60. Operates machinery as primary or seasonal business.
- **Pain Points**:
  - Machinery sits idle outside peak weeks; fragmented calls make route planning inefficient.
  - Deadhead travel (unpaid mobilization between distant villages) erodes margins.
  - Verbal bookings lead to no-shows, scope disputes (actual vs stated acreage), and delayed cash settlement.
  - Reliable owners have no portable reputation record to justify fair rates.
- **Goals**: Increase seasonal utilization, cluster nearby jobs to cut deadhead travel, lock in clear terms before mobilizing, and build a verifiable track record.

### 2.3 Secondary: Village Coordinator / Assisted-Booking Helper (KhetCluster Facilitator)
- **Profile**: Progressive farmer, FPO member, input dealer, or village youth trusted locally.
- **Role**: Assists low-literacy farmers with booking ("Village Access") and facilitates voluntary shared mobilization ("KhetCluster" — *proposed feature requiring field validation*).
- **Constraints**: Cannot bind a farmer to a booking without that farmer's explicit individual consent; cannot alter quoted pricing privately.

### 2.4 System: Platform Administrator
- **Responsibilities**: Verify owner identity and equipment documents, review flagged disputes, monitor Reliability Ledger integrity, manage seeded/regional catalog data, and oversee rescue escalations.

---

## 3. Core Problems & Use Cases

### 3.1 Core Problems

| Problem | Impact on Farmer / Owner | Current Workaround | Khetrio Response |
|---|---|---|---|
| **Unreliable fulfilment** | Missed sowing/harvest window; idle machine slots | Parallel verbal bookings with multiple owners | Transactional booking lifecycle, Reliability Ledger, Rescue Booking |
| **Opaque total cost** | Post-job disputes over diesel, transport, operator | Verbal estimation, informal haggling | Upfront itemized All-In Price (base + transport + operator + fuel policy) |
| **Fragmented small-plot demand** | Owners skip small plots due to mobilization cost | Farmers wait until nearby large farm finishes | KhetCluster (*proposed*): voluntary neighboring-plot coordination |
| **No equipment condition / trust signal** | Mid-field breakdowns, poor tillage/harvest quality | Word-of-mouth only | Condition self-assessment + service history + bilateral post-job reviews |
| **Digital & connectivity exclusion** | Farmers in fields cannot use heavy, English-only apps | Phone calls, WhatsApp voice notes, middlemen | Gujarati/Hindi/English UI, voice-assisted discovery, offline draft queue |
| **Privacy & off-platform leakage** | Spam calls or bypassing platform before commitment | Sharing personal phone numbers publicly | Owner private phone hidden by RLS until booking is accepted |

### 3.2 Primary Use Cases

#### UC-01: Farmer Discovers and Books Machinery
- **Actor**: Smallholder Farmer (or Assisted Helper via Village Access).
- **Precondition**: Farmer is authenticated (phone OTP) and has at least one farm plot (GPS pin or village/taluka selection).
- **Flow**:
  1. Farmer selects operation type (e.g., *Rotavation*, *Deep Ploughing*, *Groundnut Digging*, *Threshing*) via tap or Gujarati/Hindi voice input.
  2. System queries PostGIS (`ST_DWithin`) for active, non-conflicting equipment within configurable radius (default 15 km).
  3. Results show **Availability Pulse** (real-time slot status), **All-In Price** breakdown, distance, condition grade, and **Reliability Ledger** summary.
  4. Farmer selects a machine and time window; client checks cached/live availability, and server enforces overlap rules.
  5. Farmer attaches an optional voice note (e.g., field access instructions) and submits a `pending` booking request.
  6. Owner receives push/SMS notification (private farmer contact remains masked until acceptance, or only village/plot area is shown).
  7. Owner accepts or rejects within SLA (default 2 hours).
  8. On acceptance: database transactionally locks the slot (`accepted` status, enforced by PostgreSQL exclusion constraint), reveals direct contact details to both parties via RLS, and records the confirmed schedule.
- **Exceptional Flows**:
  - Offline: Farmer saves a local draft (`draft_offline`) and syncs automatically on reconnect; server re-validates availability before creating `pending` request.
  - Slot conflict: If another farmer's request was accepted first, the system returns a conflict state and surfaces **Nearby Alternatives**.

#### UC-02: Owner Manages Fleet, Calendar, and Incoming Requests
- **Actor**: Equipment Owner.
- **Flow**:
  1. Owner registers machine with category, HP/width specs, photos, condition grade, service/equipment history, base rate (per hour/acre), mobilization rate (per km), operator inclusion, and fuel policy.
  2. Owner sets blackout/maintenance windows on the equipment calendar.
  3. Owner reviews incoming booking requests showing plot distance, crop/operation, requested window, and estimated payout.
  4. Owner accepts (triggering transactional lock) or declines with a reason code.
  5. On job day: Owner marks `in_progress` and `completed`. Both parties submit bilateral ratings and condition feedback.

#### UC-03: KhetCluster — Voluntary Village Coordination (*Proposed — Requires Field Validation*)
- **Actors**: Village Coordinator, 2+ Neighboring Farmers, Equipment Owner.
- **Status**: **Proposed capability requiring field validation** (not assumed validated).
- **Flow**:
  1. System surfaces compatible `pending` or planned needs in the same village/cluster within a configurable radius (e.g., 3 km) and time window (e.g., 5 days).
  2. Coordinator proposes a shared mobilization schedule to each farmer individually.
  3. **Individual Consent Rule**: Each farmer reviews their own itemized price (including their transparent share of transport mobilization) and individually taps Accept or Decline. No group lock-in.
  4. Each consenting farmer holds an independent booking record linked to the `cluster_id`.
  5. If one farmer cancels, remaining farmers see updated transparent transport shares and retain cancellation rights.

#### UC-04: Rescue Booking — Emergency Replacement
- **Actor**: Farmer whose `accepted`/`confirmed` booking fails.
- **Trigger**: Owner cancels within 24 hours of start time, fails to arrive past grace window, or reports breakdown.
- **Flow**:
  1. Farmer (or system on owner cancellation) triggers **Rescue Booking** from the affected booking.
  2. System searches PostGIS for nearest available compatible equipment (excluding the failed machine).
  3. Results prioritize verified, high-reliability owners within 10–25 km with immediate slot availability.
  4. Farmer confirms replacement in one tap; original booking is marked `cancelled_by_owner` / `rescue_triggered`, and owner's Reliability Ledger records the cancellation event.

#### UC-05: Village Access & Assisted Booking
- **Actor**: Trusted Helper / Village Coordinator / Family Member on shared or own device.
- **Flow**: Helper creates/selects a farmer profile on behalf of an offline or low-literacy farmer, records farmer's verbal consent/voice note, submits booking, and receives status updates to relay to the farmer.

#### UC-06: FarmWork Finder (Operator & Agri-Labor Discovery)
- **Actor**: Farmer or Equipment Owner needing a skilled operator or seasonal farm labor.
- **Flow**: Post a structured work need (operation/skill, village, dates, daily/hourly wage) or browse available local operators/workers.

---

## 4. Product Goals & Success Metrics

| Goal | Metric | Pilot Target (Month 3–6) | Post-Pilot Target (Month 12) |
|---|---|---|---|
| **Fulfilment Reliability** | % of accepted bookings completed without owner no-show | ≥ 80% | ≥ 90% |
| **Pricing Transparency** | % of completed bookings matching upfront all-in quote | ≥ 95% | ≥ 99% |
| **Supply Utilization** | Active machines completing ≥ 4 bookings/month in season | 50 machines | 500 machines |
| **Rescue Recovery** | % of <24h cancellations re-booked within 4 hours | ≥ 60% | ≥ 80% |
| **KhetCluster Validation** | Pilot clusters formed with ≥ 2 consenting farmers | 10 pilot clusters | 25% of eligible village bookings |
| **Accessibility** | Bookings initiated via Gujarati/Hindi UI or voice assist | ≥ 50% | ≥ 70% |
| **Offline Resilience** | Drafts created offline that sync cleanly without data loss | ≥ 95% | ≥ 99% |

---

## 5. Functional Requirements

### 5.1 Farmer (Seeker)

| ID | Requirement | Priority |
|---|---|---|
| FR-F-01 | Register and manage farm plots via GPS pin or village/taluka fallback | P0 |
| FR-F-02 | Search machinery by operation, date/time window, radius, and category | P0 |
| FR-F-03 | View itemized All-In Price (base + transport + operator + fuel policy) before requesting | P0 |
| FR-F-04 | View Availability Pulse, Reliability Ledger score, condition grade, equipment history, and reviews | P0 |
| FR-F-05 | Submit booking request with optional Gujarati/Hindi/English voice note | P0 |
| FR-F-06 | Receive real-time booking status updates (Realtime + push/SMS fallback) | P0 |
| FR-F-07 | View Nearby Alternatives automatically when preferred equipment is unavailable | P0 |
| FR-F-08 | Trigger Rescue Booking when an accepted booking is cancelled <24h or breaks down | P1 |
| FR-F-09 | Submit bilateral post-completion rating (1–5) and structured condition/punctuality tags | P0 |
| FR-F-10 | Draft bookings offline and auto-sync when connectivity returns | P1 |
| FR-F-11 | Use Gujarati, Hindi, and English UI with voice-assisted search discovery | P0 (UI) / P1 (Voice) |
| FR-F-12 | Opt in/out of KhetCluster proposals with individual pricing breakdown | P2 |
| FR-F-13 | Browse and post on FarmWork Finder | P2 |

### 5.2 Equipment Owner (Provider)

| ID | Requirement | Priority |
|---|---|---|
| FR-O-01 | Register equipment with specs, real photos, condition grade, and maintenance history | P0 |
| FR-O-02 | Configure transparent pricing rules (hourly/acre rate, transport/km, operator, fuel policy) | P0 |
| FR-O-03 | Manage availability calendar and blackout/maintenance periods | P0 |
| FR-O-04 | Review incoming requests (plot area, crop, distance, payout) without exposing private contact pre-acceptance | P0 |
| FR-O-05 | Accept or decline booking requests transactionally (database-enforced overlap check) | P0 |
| FR-O-06 | Update job lifecycle (`in_progress`, `completed`, `cancelled`) and rate farmer | P0 |
| FR-O-07 | View Reliability Ledger breakdown and utilization/earnings summary | P1 |
| FR-O-08 | Respond to priority Rescue Booking requests | P1 |

### 5.3 Coordinator & Admin

| ID | Requirement | Priority |
|---|---|---|
| FR-C-01 | Village Access: assist a farmer with plot setup and booking submission | P1 |
| FR-C-02 | KhetCluster: view nearby compatible needs and propose shared mobilization individually | P2 |
| FR-A-01 | Admin: verify owner KYC/equipment docs (no fabricated verification badges) | P0 |
| FR-A-02 | Admin: review and resolve booking disputes and audit Reliability Ledger anomalies | P1 |

---

## 6. Non-Functional Requirements

| Category | Requirement | Target / Enforcement |
|---|---|---|
| **Security & Privacy** | Private owner/farmer phone numbers hidden until booking acceptance | Enforced by PostgreSQL RLS + `private_contacts` table |
| **Data Integrity** | Zero overlapping `accepted` / `confirmed` / `in_progress` bookings for same machine | Enforced by PostgreSQL `EXCLUDE USING gist` constraint |
| **Authorization** | Never trust client-side role or state checks | Enforced by RLS policies and SECURITY DEFINER RPCs |
| **Performance** | PostGIS radius search latency (p95) | < 500 ms for 50 km radius |
| **Performance** | First-load web & Android cold start on mid-range 4G/3G devices | < 3s interactive on cached shell |
| **Accessibility** | Touch target minimum size | ≥ 48×48 dp (mobile) / ≥ 44×44 px (web) |
| **Accessibility** | Text contrast & minimum body size | ≥ 4.5:1 contrast; ≥ 16px body text |
| **States** | Every async view handles Loading, Error, Empty, Success, and Offline states | Mandatory UI checklist |
| **Data Residency** | Primary database hosted in India | Supabase `ap-south-1` (Mumbai) |

---

## 7. Acceptance Criteria

1. **Overlap Prevention**: Two concurrent `accept_booking` calls for overlapping `tstzrange` windows on the same `equipment_id` result in exactly one `accepted` booking and one deterministic conflict error—verified at the PostgreSQL level.
2. **Contact Privacy**: An unauthenticated or pre-acceptance authenticated query to `equipment` or `profiles` cannot read the owner's phone number; after `bookings.status = 'accepted'`, both parties can read each other's contact via RLS.
3. **All-In Pricing**: Every booking stores an immutable `price_breakdown` JSON snapshot at request time so later owner rate edits do not silently change an active booking.
4. **Honest UI**: Zero fake buttons, zero fabricated "Verified" badges without an underlying `trust_verifications` record, and clear distinction between real and simulated integrations in demo mode.
5. **Multilingual & Offline**: Switching between Gujarati, Hindi, and English updates all core booking labels; turning off network allows saving a booking draft locally and syncing on reconnect.
