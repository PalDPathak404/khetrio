# Khetrio Database Schema & Security Design (PostgreSQL + PostGIS)

## 1. Extensions & Conventions

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
```

- **Monetary Values**: Stored as integer **paise** (`bigint` / `integer`) to eliminate floating-point rounding errors (e.g., ₹1,200 = `120000`).
- **Timestamps**: All timestamps use `timestamptz` in UTC; UI formats to `Asia/Kolkata`.
- **Geospatial**: All spatial columns use `geography(Point, 4326)` for accurate meter/kilometer `ST_DWithin` and `ST_Distance` calculations.
- **Primary Keys**: `uuid` generated via `gen_random_uuid()`.

---

## 2. Core Enumerations

```sql
CREATE TYPE user_role AS ENUM ('farmer', 'owner', 'coordinator', 'admin');
CREATE TYPE preferred_lang AS ENUM ('gu', 'hi', 'en');
CREATE TYPE kyc_status AS ENUM ('unverified', 'pending', 'verified', 'rejected');
CREATE TYPE equipment_category AS ENUM (
  'tractor', 'rotavator', 'cultivator', 'plough', 'seed_drill',
  'sprayer', 'harvester', 'thresher', 'laser_leveler', 'trailer'
);
CREATE TYPE rate_unit AS ENUM ('per_hour', 'per_acre', 'per_day');
CREATE TYPE fuel_policy AS ENUM ('included', 'farmer_pays', 'actual_split');
CREATE TYPE condition_grade AS ENUM ('excellent', 'good', 'fair');
CREATE TYPE booking_status AS ENUM (
  'pending',            -- Farmer requested; awaiting owner response
  'accepted',           -- Owner accepted; slot locked in DB; contacts revealed
  'confirmed',          -- Ready for execution (after deposit/confirmation if applicable)
  'in_progress',        -- Operator/machine on field
  'completed',          -- Work finished; eligible for bilateral review
  'rejected',           -- Owner declined
  'expired',            -- Owner did not respond within SLA
  'cancelled_by_farmer',
  'cancelled_by_owner', -- Triggers Rescue Booking eligibility if <24h before start
  'disputed'
);
CREATE TYPE settlement_status AS ENUM ('unpaid', 'escrow_held', 'released', 'refunded', 'cash_settled');
```

---

## 3. Relational Schema

### 3.1 `villages`
Reference table for Gujarat districts, talukas, and villages so farmers without reliable GPS can select their village center.
- `id` (`uuid` PK)
- `state` (`text`, default `'Gujarat'`)
- `district` (`text`, NOT NULL)
- `taluka` (`text`, NOT NULL)
- `name` (`text`, NOT NULL)
- `name_gu` (`text`)
- `centroid` (`geography(Point, 4326)`, NOT NULL)
- Index: `GIST (centroid)`, `BTREE (district, taluka, name)`.

### 3.2 `profiles`
Public/platform-safe user profile (linked 1:1 to `auth.users(id)`). **Contains no private phone numbers.**
- `id` (`uuid` PK, FK → `auth.users.id` ON DELETE CASCADE)
- `role` (`user_role`, NOT NULL, default `'farmer'`)
- `display_name` (`text`, NOT NULL)
- `village_id` (`uuid`, FK → `villages.id`)
- `language` (`preferred_lang`, NOT NULL, default `'gu'`)
- `kyc_status` (`kyc_status`, NOT NULL, default `'unverified'`)
- `is_assisted_account` (`boolean`, default `false`) — true for Village Access profiles
- `created_at` (`timestamptz`, default `now()`)
- `updated_at` (`timestamptz`, default `now()`)

### 3.3 `private_contacts`
Strictly gated contact table. Never exposed in search or public queries.
- `user_id` (`uuid` PK, FK → `profiles.id` ON DELETE CASCADE)
- `phone_e164` (`text`, NOT NULL)
- `whatsapp_e164` (`text`)
- `upi_id` (`text`)
- `updated_at` (`timestamptz`, default `now()`)

### 3.4 `plots`
Farmer land parcels for accurate distance and operation matching.
- `id` (`uuid` PK)
- `farmer_id` (`uuid`, FK → `profiles.id` ON DELETE CASCADE)
- `village_id` (`uuid`, FK → `villages.id`)
- `name` (`text`, NOT NULL) — e.g., *"Vadi Plot 1"*
- `area_acres` (`numeric(6,2)`, CHECK `area_acres > 0`)
- `primary_crop` (`text`)
- `location` (`geography(Point, 4326)`, NOT NULL)
- `location_source` (`text`, CHECK `location_source IN ('gps', 'village_centroid', 'manual_pin')`)
- `created_at` (`timestamptz`, default `now()`)
- Index: `GIST (location)`, `BTREE (farmer_id)`.

### 3.5 `equipment`
Registered agricultural machinery.
- `id` (`uuid` PK)
- `owner_id` (`uuid`, FK → `profiles.id` ON DELETE CASCADE)
- `village_id` (`uuid`, FK → `villages.id`)
- `category` (`equipment_category`, NOT NULL)
- `title` (`text`, NOT NULL) — e.g., *"Mahindra 575 DI + 6ft Rotavator"*
- `specs` (`jsonb`, NOT NULL, default `'{}'`) — e.g., `{"hp": 45, "width_ft": 6, "year": 2022}`
- `condition_grade` (`condition_grade`, NOT NULL, default `'good'`)
- `photo_urls` (`text[]`, NOT NULL, default `'{}'`)
- `base_rate_paise` (`integer`, NOT NULL, CHECK `base_rate_paise > 0`)
- `rate_unit` (`rate_unit`, NOT NULL, default `'per_hour'`)
- `transport_rate_per_km_paise` (`integer`, NOT NULL, default `0`, CHECK `transport_rate_per_km_paise >= 0`)
- `operator_included` (`boolean`, NOT NULL, default `true`)
- `operator_fee_paise` (`integer`, NOT NULL, default `0`)
- `fuel_policy` (`fuel_policy`, NOT NULL, default `'included'`)
- `service_radius_km` (`integer`, NOT NULL, default `20`, CHECK `service_radius_km BETWEEN 1 AND 100`)
- `location` (`geography(Point, 4326)`, NOT NULL)
- `is_active` (`boolean`, NOT NULL, default `true`)
- `created_at` (`timestamptz`, default `now()`)
- Indexes: `GIST (location)`, `BTREE (owner_id)`, `BTREE (category, is_active)`.

### 3.6 `equipment_availability`
Owner-defined blackout or maintenance windows.
- `id` (`uuid` PK)
- `equipment_id` (`uuid`, FK → `equipment.id` ON DELETE CASCADE)
- `blocked_range` (`tstzrange`, NOT NULL)
- `reason` (`text`, CHECK `reason IN ('maintenance', 'personal_use', 'offline_booking')`)
- `notes` (`text`)
- Index: `GIST (equipment_id, blocked_range)`.

### 3.7 `equipment_history`
Transparent maintenance and service log for condition trust.
- `id` (`uuid` PK)
- `equipment_id` (`uuid`, FK → `equipment.id` ON DELETE CASCADE)
- `event_date` (`date`, NOT NULL)
- `event_type` (`text`, CHECK `event_type IN ('service', 'blade_replacement', 'engine_overhaul', 'inspection')`)
- `summary` (`text`, NOT NULL)
- `created_at` (`timestamptz`, default `now()`)

### 3.8 `khet_clusters` & `khet_cluster_members` (*Proposed — Field Validation*)
- `khet_clusters`:
  - `id` (`uuid` PK)
  - `village_id` (`uuid`, FK → `villages.id`)
  - `coordinator_id` (`uuid`, FK → `profiles.id`)
  - `equipment_id` (`uuid`, FK → `equipment.id`)
  - `operation_type` (`text`, NOT NULL)
  - `target_window` (`tstzrange`, NOT NULL)
  - `status` (`text`, CHECK `status IN ('proposed', 'forming', 'scheduled', 'completed', 'cancelled')`)
- `khet_cluster_members`:
  - `id` (`uuid` PK)
  - `cluster_id` (`uuid`, FK → `khet_clusters.id` ON DELETE CASCADE)
  - `farmer_id` (`uuid`, FK → `profiles.id`)
  - `plot_id` (`uuid`, FK → `plots.id`)
  - `farmer_consent` (`boolean`, NOT NULL, default `false`) — **must be individually consented**
  - `consented_at` (`timestamptz`)
  - `mobilization_share_paise` (`integer`, NOT NULL)
  - `booking_id` (`uuid` UNIQUE, FK → `bookings.id`)

### 3.9 `bookings`
Core transactional table with **database-enforced overlap prevention**.
- `id` (`uuid` PK)
- `farmer_id` (`uuid`, FK → `profiles.id`)
- `equipment_id` (`uuid`, FK → `equipment.id`)
- `plot_id` (`uuid`, FK → `plots.id`)
- `cluster_id` (`uuid`, FK → `khet_clusters.id`, nullable)
- `rescue_parent_booking_id` (`uuid`, FK → `bookings.id`, nullable)
- `assisted_by_user_id` (`uuid`, FK → `profiles.id`, nullable) — Village Access helper
- `operation_type` (`text`, NOT NULL)
- `time_range` (`tstzrange`, NOT NULL)
- `status` (`booking_status`, NOT NULL, default `'pending'`)
- `all_in_price_paise` (`integer`, NOT NULL)
- `price_breakdown` (`jsonb`, NOT NULL) — immutable snapshot `{base_paise, transport_paise, operator_paise, cluster_discount_paise, fuel_policy, distance_km}`
- `settlement_status` (`settlement_status`, NOT NULL, default `'unpaid'`)
- `voice_note_path` (`text`)
- `sla_expires_at` (`timestamptz`, NOT NULL)
- `accepted_at` (`timestamptz`)
- `completed_at` (`timestamptz`)
- `cancellation_reason` (`text`)
- `created_at` (`timestamptz`, default `now()`)

#### Database-Enforced Overlap Prevention
```sql
ALTER TABLE bookings
  ADD CONSTRAINT no_overlapping_active_bookings
  EXCLUDE USING gist (
    equipment_id WITH =,
    time_range WITH &&
  )
  WHERE (status IN ('accepted', 'confirmed', 'in_progress'));
```
This constraint guarantees at the PostgreSQL storage/index level that **no two concurrent transactions can ever accept overlapping bookings for the same machine**, regardless of frontend or API race conditions.

### 3.10 `reviews`
Bilateral post-completion ratings.
- `id` (`uuid` PK)
- `booking_id` (`uuid`, FK → `bookings.id` ON DELETE CASCADE)
- `reviewer_id` (`uuid`, FK → `profiles.id`)
- `reviewee_id` (`uuid`, FK → `profiles.id`)
- `rating` (`smallint`, CHECK `rating BETWEEN 1 AND 5`)
- `condition_rating` (`smallint`, CHECK `condition_rating BETWEEN 1 AND 5`)
- `on_time` (`boolean`)
- `tags` (`text[]`, default `'{}'`)
- `comment` (`text`)
- `created_at` (`timestamptz`, default `now()`)
- Unique constraint: `UNIQUE (booking_id, reviewer_id)`.

### 3.11 `trust_verifications` & `disputes`
- `trust_verifications`: `id`, `user_id`, `equipment_id` (nullable), `doc_type` (`aadhaar_masked`, `rc_book`, `field_visit`), `doc_storage_path`, `status` (`pending`, `approved`, `rejected`), `reviewed_by`, `reviewed_at`.
  - **Rule**: UI may only show a "Verified" badge when `status = 'approved'` exists here.
- `disputes`: `id`, `booking_id`, `raised_by`, `reason_code`, `description`, `evidence_paths`, `status` (`open`, `mediating`, `resolved`, `closed`), `resolution_notes`, `resolved_by`.

### 3.12 `farmwork_posts`
For FarmWork Finder (operator & agricultural labor discovery).
- `id` (`uuid` PK)
- `poster_id` (`uuid`, FK → `profiles.id`)
- `village_id` (`uuid`, FK → `villages.id`)
- `role_needed` (`text`, NOT NULL) — e.g., `'tractor_operator'`, `'harvest_labor'`
- `work_dates` (`daterange`, NOT NULL)
- `wage_paise` (`integer`, NOT NULL)
- `wage_unit` (`text`, CHECK `wage_unit IN ('per_day', 'per_hour')`)
- `status` (`text`, CHECK `status IN ('open', 'filled', 'closed')`)

---

## 4. Transactional Acceptance & Reliability Ledger

### 4.1 `accept_booking(p_booking_id uuid)` RPC
Executed as `SECURITY DEFINER` with `SET search_path = public`:
1. Lock the target booking row (`SELECT * FROM bookings WHERE id = p_booking_id FOR UPDATE`).
2. Verify `auth.uid() = equipment.owner_id` (via join to `equipment`).
3. Verify `status = 'pending'` and `sla_expires_at > now()`.
4. Check `equipment_availability` for overlapping `blocked_range && time_range`; raise exception if blocked.
5. Update `bookings SET status = 'accepted', accepted_at = now()` — if another transaction already accepted an overlapping booking, `no_overlapping_active_bookings` raises `exclusion_violation (23P01)`, which returns a clean `SLOT_CONFLICT` error to the client.
6. Optionally mark other overlapping `pending` requests for that machine as `rejected` (with reason `'slot_taken_by_prior_acceptance'`) or notify those farmers with **Nearby Alternatives**.

### 4.2 `reliability_ledger` View
Computed dynamically (or materialized + refreshed on booking/review changes) from real `bookings` and `reviews`:
- `owner_id`
- `total_accepted` (`count` where status in `accepted, confirmed, in_progress, completed, cancelled_by_owner`)
- `completed_count`
- `owner_cancelled_count` (especially `<24h` before `lower(time_range)`)
- `completion_rate` (`completed_count / NULLIF(total_accepted, 0)`)
- `avg_rating` & `avg_condition_rating`
- `on_time_rate`

---

## 5. Row-Level Security (RLS) Policies

RLS is **enabled on every table** (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`).

| Table | `SELECT` Policy | `INSERT` / `UPDATE` / `DELETE` Policy |
|---|---|---|
| `villages` | Public / authenticated read | Admin only |
| `profiles` | Authenticated read (non-sensitive fields only) | User can insert/update own row (`auth.uid() = id`); cannot self-modify `kyc_status` |
| `private_contacts` | `auth.uid() = user_id` **OR** `EXISTS (SELECT 1 FROM bookings b JOIN equipment e ON e.id = b.equipment_id WHERE b.status IN ('accepted','confirmed','in_progress','completed') AND ((b.farmer_id = auth.uid() AND e.owner_id = private_contacts.user_id) OR (e.owner_id = auth.uid() AND b.farmer_id = private_contacts.user_id)))` | `auth.uid() = user_id` only |
| `plots` | `auth.uid() = farmer_id` (or coordinator/owner only via booking summary RPC) | `auth.uid() = farmer_id` (or `assisted_by` with consent) |
| `equipment` | Public/authenticated read where `is_active = true` or `auth.uid() = owner_id` | `auth.uid() = owner_id` |
| `bookings` | `auth.uid() = farmer_id` OR `auth.uid() IN (SELECT owner_id FROM equipment WHERE id = equipment_id)` OR `auth.uid() = assisted_by_user_id` OR admin | Insert via `create_booking_request` RPC; state transitions via `accept_booking` / `update_booking_status` RPCs |
| `reviews` | Authenticated read | Insert only if `auth.uid()` is farmer or owner on a `completed` booking |
| `trust_verifications` | `auth.uid() = user_id` OR admin | Owner inserts; **only admin** updates `status` |
| `khet_cluster_members` | Cluster coordinator or `auth.uid() = farmer_id` | Only `auth.uid() = farmer_id` may set `farmer_consent = true` |

---

## 6. PostGIS Discovery Query Pattern

```sql
SELECT
  e.id,
  e.title,
  e.category,
  e.base_rate_paise,
  e.rate_unit,
  e.transport_rate_per_km_paise,
  e.condition_grade,
  ST_Distance(e.location, p_plot_location) / 1000.0 AS distance_km,
  NOT EXISTS (
    SELECT 1 FROM bookings b
    WHERE b.equipment_id = e.id
      AND b.status IN ('accepted', 'confirmed', 'in_progress')
      AND b.time_range && p_requested_range
  ) AND NOT EXISTS (
    SELECT 1 FROM equipment_availability ea
    WHERE ea.equipment_id = e.id
      AND ea.blocked_range && p_requested_range
  ) AS is_available_for_slot
FROM equipment e
WHERE e.is_active = true
  AND e.category = p_category
  AND ST_DWithin(e.location, p_plot_location, p_radius_meters)
ORDER BY is_available_for_slot DESC, distance_km ASC;
```
