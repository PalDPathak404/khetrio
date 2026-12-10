# CLAUDE.md — Persistent Project Context & Engineering Rules

## 1. Project Identity
- **Name**: Khetrio — *Machinery when your farm needs it.*
- **Category**: Village-level farm operations & agricultural machinery coordination network.
- **Initial Market**: Gujarat, India (Gujarati `gu`, Hindi `hi`, English `en`).
- **Team**: Solo developer.
- **Stack**: `pnpm` monorepo · Next.js (TypeScript) · Expo React Native Android-first (TypeScript) · Supabase (PostgreSQL + PostGIS + Auth + Storage + Realtime).

---

## 2. Non-Negotiable Engineering Rules

1. **Server-Enforced Invariants Only**:
   - Never trust frontend-only booking, pricing, or authorization checks.
   - Overlapping accepted bookings **must** be prevented at the PostgreSQL level via `EXCLUDE USING gist (equipment_id WITH =, time_range WITH &&) WHERE (status IN ('accepted', 'confirmed', 'in_progress'))` and transactional `SELECT ... FOR UPDATE` RPCs.
2. **Contact Privacy via RLS**:
   - Private phone/WhatsApp/UPI details live in `private_contacts`, never in `profiles`.
   - RLS must block reading another user's `private_contacts` until a `bookings` row between them reaches `accepted`, `confirmed`, `in_progress`, or `completed`.
3. **Least-Privilege RLS**:
   - Every table must have RLS enabled with explicit `SELECT`, `INSERT`, `UPDATE`, and `DELETE` policies.
4. **Honesty & Zero Fake UI**:
   - Never add fake buttons, placeholder "Verified" badges without a `trust_verifications` approval record, or fabricated competitor/test claims.
   - Clearly distinguish real features from simulated demo integrations.
5. **Every Screen Handles All 5 States**:
   - Loading (skeletons), Error (clear message + retry), Empty (helpful recovery action), Success, and Offline (cached timestamp + draft queue).
6. **Lean Solo-Developer Discipline**:
   - Avoid unnecessary dependencies, premature microservices, or overengineering.
   - Share domain types, Zod schemas, pricing math, state-machine rules, and i18n in `packages/shared`. Do not force shared UI components that compromise web or native Android UX.
7. **Design & Accessibility**:
   - Palette: Deep forest green (`#143326` / `#1B4332`), warm ivory (`#FBF9F4`), muted sage (`#DCE5DD` / `#52725D`), restrained harvest gold (`#C58B2A`).
   - No generic AI gradients, neon, decorative animations, or emoji-based UI.
   - Minimum `48×48 dp` touch targets on mobile, `≥ 16px` body text, `≥ 4.5:1` contrast.
8. **Product Accuracy**:
   - Treat **KhetCluster** as a *proposed feature requiring field validation*, not an already validated capability.

---

## 3. Testing Requirements

Before marking any implementation task complete:
- **Database/RLS**: Verify overlap exclusion constraint under concurrent acceptance, verify `private_contacts` RLS pre- and post-acceptance, and verify price snapshot immutability.
- **Shared Package**: Unit test all pricing calculators, Zod schemas, and booking state-machine transitions.
- **Web & Mobile**: Run TypeScript typecheck (`tsc --noEmit`), lint, and build/test checks without skipped assertions.

---

## 4. Git & Change Safety

- **Do not** run `git commit`, `git push`, `git reset --hard`, or destructive history rewrites unless explicitly instructed by the user.
- Keep changes tightly scoped to the requested phase/task; do not refactor unrelated files or invent speculative features.
- Preserve existing documentation comments and user modifications.
- When committing (only when requested), end commit messages with `Co-Authored-By: Claude Opus 4.5 <noreply@anthropic.com>` if following the repo's established attribution convention.
