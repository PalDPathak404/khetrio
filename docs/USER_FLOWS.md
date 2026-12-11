# Khetrio User Flows

Every workflow below explicitly defines **happy paths**, **loading/offline states**, and **failure/exceptional states** so neither web nor Android clients leave rural users stranded.

---

## 1. Farmer Flows (Seeker)

### 1.1 Onboarding & Plot Setup
1. **Language Selection**: First screen presents large tactile cards for **ગુજરાતી (Gujarati)**, **हिन्दी (Hindi)**, and **English**.
2. **Authentication**: Enter 10-digit Indian mobile number → receive OTP → verify.
   - *Failure State*: SMS delay > 30s → show "Resend OTP" countdown + clear error message in selected language.
3. **Plot Registration**:
   - Option A: Tap **"Use Current Field GPS"** (with accuracy indicator; warns if >100m accuracy).
   - Option B: Select **District → Taluka → Village** from dropdown (uses `villages.centroid`).
   - Enter plot name, area (acres/vigha converter for Gujarat), and primary crop.

### 1.2 Discovery & Booking Request (UC-01)
1. **Search**: Farmer selects operation/equipment category via large illustrated cards OR taps **Voice Search** (e.g., *"રોટાવેટર"*).
   - *Voice Failure/Ambiguity*: Shows recognized text + editable operation chips + instant manual tap grid.
2. **Availability Pulse & Results**:
   - *Loading*: Skeleton cards matching exact layout height.
   - *Empty*: "No machines available within 15 km for this slot" → 1-tap button to **"Expand to 30 km"** or **"Shift date +1 day"**.
   - *Offline*: Shows cached village listings with amber banner: *"Offline — showing listings from [timestamp]. Availability will be re-checked before submitting."*
3. **Detail & All-In Price Breakdown**:
   - Displays genuine equipment photos, condition grade, equipment history summary, Reliability Ledger metrics (completion %, on-time %, reviews), and **All-In Price Breakdown**:
     - Base rental (`₹X × hours/acres`)
     - Mobilization/transport (`₹Y × distance km`)
     - Operator fee (Included or `₹Z`)
     - Fuel policy (`Included` / `Farmer pays diesel`)
   - **Privacy Notice**: Owner's phone number is masked (`+91 98XXX XX210`) until the owner accepts.
4. **Submit Request**:
   - Farmer picks date/time window, optionally records a 30-second **Voice Note** (stored in `voice-notes` bucket), and taps **Send Request**.
   - *Offline State*: Saves as `draft_offline` locally; auto-syncs on reconnect after re-verifying slot availability.
   - *Success State*: Shows `pending` booking card with 2-hour owner response countdown.

### 1.3 Exceptional Booking States
- **Owner Rejects or 2h SLA Expires**: Farmer receives push/SMS alert; booking shows `rejected`/`expired` with 1-tap **"View Nearby Alternatives"** pre-filtered to the same slot and operation.
- **Concurrent Slot Conflict**: If another farmer's request was accepted milliseconds earlier, server returns `SLOT_CONFLICT` → UI explains clearly and opens Nearby Alternatives.
- **Owner Cancels <24h Before Start → Rescue Booking (UC-04)**:
  1. Farmer receives urgent alert and sees **"Find Rescue Machine"** primary CTA.
  2. System queries nearest available compatible machines, highlighting verified high-reliability owners.
  3. Farmer confirms replacement in one tap; `rescue_parent_booking_id` links the new booking to the failed one.

### 1.4 Post-Job Completion & Review
- Once owner marks `completed`, farmer confirms completion and submits 1–5 star rating, equipment condition rating, punctuality toggle, and optional tags.
- *Dispute Path*: If work was incomplete or price deviated from the snapshot, farmer taps **"Report Issue"**, selects reason code, attaches optional photo/voice note, and creates a `disputes` record.

---

## 2. Equipment Owner Flows (Provider)

### 2.1 Equipment Registration & Calendar
1. Owner completes profile + uploads **Trust Verification** docs (Aadhaar masked / Tractor RC book) for Admin review.
   - *Honesty Rule*: Until Admin approves `trust_verifications`, listing shows *"Verification Pending"*—never a verified badge.
2. Owner adds machine: category, specs (HP, width, year), real photos, condition grade, maintenance history log, and transparent pricing rules (base rate, per-km transport, operator, fuel policy).
3. Owner marks personal/maintenance blackout windows on the **Availability Calendar**.

### 2.2 Managing Incoming Requests (UC-02)
1. Owner receives push/SMS notification for new `pending` request (shows village, distance, crop, acres, time window, and total payout—farmer phone stays masked).
2. Owner taps **Accept** or **Decline** (with reason code).
   - *Concurrency Failure*: If owner already accepted an overlapping booking, `accept_booking` RPC returns `SLOT_CONFLICT` and prevents double-booking.
   - *Success*: Status becomes `accepted`, slot locks in PostgreSQL, and both parties' direct phone numbers unlock via RLS.
3. **Execution**: On job day, owner taps **Start Job** (`in_progress`) → **Complete Job** (`completed`), records settlement (`cash_settled` or UPI reference), and rates farmer.

---

## 3. Village Coordinator Flows (Village Access & KhetCluster)

### 3.1 Village Access (Assisted Booking)
1. Coordinator opens **Assisted Mode**, selects or registers a farmer's name + village + plot, records farmer's voice consent note, and submits a booking request (`assisted_by_user_id = coordinator.id`).
2. Both coordinator and farmer (if they have a phone) receive SMS/app status updates.

### 3.2 KhetCluster Coordination (*Proposed — Requires Field Validation*)
1. **Cluster Discovery**: Coordinator views system-suggested compatible needs in their village (e.g., 3 plots within 2 km needing rotavation within 5 days).
2. **Propose Mobilization**: Coordinator selects a suitable nearby owner, proposes a sequence/window, and sends individual proposals to each farmer.
3. **Individual Farmer Consent**:
   - Each farmer sees *their own* booking summary: solo transport cost vs. shared mobilization share.
   - Farmer taps **Accept** or **Decline** independently.
   - *Exceptional State*: If 1 of 3 farmers declines or cancels, remaining 2 farmers are notified of the updated transport share and must re-confirm if cost increases.

---

## 4. Administrator Flows

1. **Trust Verification Queue**: Inspect uploaded RC book / ID documents, approve or reject with reason; updates `trust_verifications.status`.
2. **Dispute Mediation**: Review booking `price_breakdown` snapshot, timeline, voice notes, and evidence photos; record resolution and update `disputes.status`.
3. **Ledger Audit**: Inspect anomalous cancellations or review patterns; freeze abusive accounts if necessary.
