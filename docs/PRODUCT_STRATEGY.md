# Khetrio Product Strategy

## 1. Vision, Mission & Positioning

- **Vision**: Every smallholder farmer in India accesses suitable agricultural machinery when their farm needs it—without hidden costs, last-minute uncertainty, or digital exclusion.
- **Mission**: Build a village-level agricultural machinery coordination network that turns fragmented local supply into reliable, transparent farm operations.
- **Tagline**: *Machinery when your farm needs it.*

### Positioning Statement
For smallholder farmers and local equipment owners in Gujarat (and later across India) who rely on unreliable word-of-mouth and opaque informal hiring, **Khetrio** is a village-level machinery coordination network that delivers **fulfilment certainty, transparent all-in pricing, and trust accountability**—unlike generic rental directories or OEM-tied portals that stop at a phone number.

---

## 2. Value Proposition

### For Smallholder Farmers (Seekers)
- **Certainty over Discovery**: Know which machine is genuinely free for your exact time window, backed by a Reliability Ledger and Rescue Booking fallback.
- **No Hidden Surprises**: See the full all-in estimate (base rate + mobilization/transport + operator + fuel policy) before sending a request.
- **Accessible by Design**: Works in Gujarati, Hindi, and English, supports voice-assisted discovery, tolerates weak rural connectivity, and supports Village Access assisted booking.

### For Equipment Owners (Providers)
- **Higher Seasonal Utilization**: Fill idle calendar gaps between major jobs without endless phone tag.
- **Reduced Deadhead Travel**: Accept nearby jobs and (once validated) KhetCluster-coordinated village runs.
- **Portable Reputation**: Turn punctuality and well-maintained machinery into a verifiable Reliability Ledger score that wins repeat work.

---

## 3. Strategic Pillars

1. **Fulfilment Reliability First**: Prevent double-booking at the database level, track owner completion/punctuality in the Reliability Ledger, and provide a Rescue Booking path when plans break.
2. **Radical Price & Condition Transparency**: Standardize itemized all-in pricing and surface equipment condition grades, maintenance logs, and bilateral reviews upfront.
3. **Village-Level Coordination (KhetCluster — Proposed)**: Instead of forcing farmers into rigid group contracts, surface compatible neighboring needs and let a trusted local coordinator propose shared mobilization while every farmer keeps individual consent and booking control.
4. **Trust & Privacy by Architecture**: Protect private phone numbers until booking acceptance, require real verification records before displaying trust badges, and keep booking state transitions server-enforced.
5. **Inclusive Rural Usability**: First-class Android and web experiences in Gujarati, Hindi, and English, with ≥48dp touch targets, low-bandwidth media handling, and offline draft queuing.

---

## 4. Product Principles

1. **Certainty > Discovery**: A smaller list of genuinely available, reliable machines beats a bloated directory of stale phone numbers.
2. **Honesty in Every State**: Never show fake verification badges, mock availability as live, or hide loading/error/offline states.
3. **Individual Consent is Non-Negotiable**: Coordination (KhetCluster) and assistance (Village Access) must never strip a farmer's control over their booking or price.
4. **Offline-Tolerant, Not Overengineered**: Build practical resilience (cached listings, local drafts, SMS/call fallbacks) without complex distributed sync engines a solo developer cannot maintain.
5. **Platform Parity Without UI Compromise**: Share domain types, validation, pricing math, and state rules across Next.js and Expo, while keeping web and native Android UX tailored to their environments.

---

## 5. Market & Beachhead Strategy

### Initial Beachhead: Gujarat (Saurashtra & Central Gujarat)
- **Why Gujarat**: Strong cotton, groundnut, wheat, and cumin cycles create sharp seasonal mechanization peaks; high Android penetration; distinct Gujarati language requirement forces genuine multilingual architecture from day one; active FPO and cooperative culture.
- **Target Pilot Districts**: Rajkot, Jamnagar, Morbi, Surendranagar, Bhavnagar (starting with 1–2 clusters of 10–15 villages rather than spreading thin).

### Supply-First Rollout
- Smallholder demand only converts if verified local equipment is bookable.
- Phase 1 focuses on onboarding 20–50 local tractor/implement owners and CHCs in a tight geographic cluster so PostGIS radius queries consistently return real, nearby options.

---

## 6. Key Assumptions & Validation Requirements

Because Khetrio is being built by a **solo developer** and introduces novel coordination concepts, every major product bet must be explicitly tracked as a hypothesis until validated in the field:

| Assumption / Hypothesis | Risk if Wrong | Validation Method | Success Signal |
|---|---|---|---|
| **H1 (All-In Pricing Adoption)**: Owners will state transparent base + transport + fuel rates upfront rather than negotiating verbally. | Owners refuse to list exact rates, reverting to "call for price." | Pilot onboarding with 15–20 Gujarat owners; test fixed-tier vs per-km mobilization templates. | ≥ 75% of pilot owners publish complete upfront rate cards. |
| **H2 (KhetCluster Viability)**: Neighboring farmers will voluntarily coordinate timing to share mobilization costs, and a local coordinator will facilitate without rent-seeking. | Farmers prefer independent timing; coordinators demand off-platform side fees or try to control bookings. | **Field validation required** before scaling: run 5–10 manual/semi-assisted clusters in 2 villages with strict individual consent UI. | ≥ 60% of proposed cluster farmers individually consent and complete jobs with fewer cancellations. |
| **H3 (Privacy Until Acceptance)**: Owners and farmers accept masked phone numbers until booking acceptance. | Users abandon booking because they want to call immediately before requesting. | A/B feedback during pilot; measure request-to-accept rate and drop-off at request step. | Owners accept ≥ 70% of requests within 2h SLA without demanding pre-request phone numbers. |
| **H4 (Voice-Assisted Discovery)**: Gujarati/Hindi voice input improves discovery for low-literacy farmers. | Dialect variations (e.g., Kathiyawadi Gujarati) cause high STT error rates and frustration. | Test voice search with 10+ rural users in target districts; pair with large visual operation icons as instant fallback. | ≥ 70% intent match rate on common operations, or seamless 1-tap visual fallback. |
| **H5 (Rescue Booking Supply)**: During peak season, alternative equipment exists within 15–25 km when a primary owner cancels. | All nearby machines are simultaneously booked during peak sowing week. | Track peak-season utilization density in pilot clusters before promising financial rescue guarantees. | ≥ 60% of simulated/real <24h cancellations find an available alternative within 25 km. |

---

## 7. Solo-Developer Operating & Sustainability Model

- **Development Reality**: Built and operated by **one solo developer** across Next.js, Expo React Native, and Supabase. Architecture, scope, and tooling must minimize operational overhead (managed Postgres/PostGIS/Auth/Storage via Supabase, Vercel hosting, EAS Build for Android).
- **Monetization Direction (Post-Validation)**:
  - Keep core onboarding free during pilot validation to remove friction.
  - Long-term options to test after proving fulfilment value: small transparent platform coordination fee (e.g., 2–3% per completed booking) or optional verified-fleet / FPO coordination SaaS tooling.
  - Avoid premature payment/escrow complexity in v1 if rural cash/direct-UPI settlement is preferred during early trust-building—record settlement status transparently first, then layer regulated payment gateway escrow once transaction volume justifies compliance overhead.
