# Khetrio

**Machinery when your farm needs it.**

Khetrio is a village-level farm operations and agricultural machinery coordination network built for smallholder farmers and local equipment owners—starting in Gujarat, India.

---

## Mission

Help smallholder farmers access suitable agricultural machinery when their farm needs it with transparent all-in pricing and fulfilment certainty, while helping local equipment owners increase machinery utilization and income.

---

## Technology Stack

- **Monorepo**: `pnpm` workspaces
- **Web**: Next.js (App Router, TypeScript, Tailwind CSS)
- **Mobile**: Expo React Native (TypeScript, Android-first)
- **Backend & Database**: Supabase (PostgreSQL, PostGIS, `btree_gist`, Auth, Storage, Realtime, Edge Functions)
- **Shared Core**: TypeScript domain types, Zod validation, pricing engine, booking state machine, and `gu`/`hi`/`en` i18n

---

## Planned Repository Structure

```text
khetrio/
├── apps/
│   ├── web/              # First-class Next.js web application
│   └── mobile/           # First-class Expo React Native Android application
├── packages/
│   ├── shared/           # Domain types, schemas, pricing, state machine, i18n
│   └── ui-tokens/        # Brand palette, typography, and spacing tokens
├── supabase/
│   ├── migrations/       # PostGIS schema, exclusion constraints, RLS, RPCs
│   ├── functions/        # Edge Functions (notifications, voice, webhooks)
│   └── seed.sql          # Gujarat pilot & demo seed data
└── *.md                  # Phase 0 architecture and product documentation
```

---

## Phase 0 Documentation

- [Product Requirements Document (PRD)](./PRD.md)
- [Product Strategy](./PRODUCT_STRATEGY.md)
- [Competitive Analysis](./COMPETITIVE_ANALYSIS.md)
- [Technical Architecture](./ARCHITECTURE.md)
- [Database Schema & RLS](./DATABASE.md)
- [User Flows](./USER_FLOWS.md)
- [Design System](./DESIGN_SYSTEM.md)
- [MVP Scope & Solo-Dev Plan](./MVP_SCOPE.md)
- [Demo Strategy](./DEMO_STRATEGY.md)
- [Engineering Context & Rules (CLAUDE.md)](./CLAUDE.md)

---

## Current Status

**Phase 0 (Documentation & Architecture)** complete. No application code or dependencies have been scaffolded yet.
