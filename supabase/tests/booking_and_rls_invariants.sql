-- Automated SQL verification suite for Khetrio database & RLS invariants.
-- Run against a migrated + seeded Supabase/PostgreSQL instance:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/booking_and_rls_invariants.sql

BEGIN;

DO $$
DECLARE
  v_farmer_1 uuid := '11111111-1111-4111-8111-111111111101';
  v_farmer_2 uuid := '11111111-1111-4111-8111-111111111102';
  v_owner_1  uuid := '22222222-2222-4222-8222-222222222201';
  v_equip_1  uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01';
  v_slot     tstzrange := tstzrange(now() + interval '12 days', now() + interval '12 days 3 hours', '[)');
  v_idem_1   uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01';
  v_idem_2   uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02';
  v_idem_3   uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee03';
  v_b1       public.bookings;
  v_b1_dup   public.bookings;
  v_b2       public.bookings;
  v_contact_count integer;
  v_conflict_caught boolean := false;
  v_request_conflict_caught boolean := false;
  v_block_conflict_caught boolean := false;
  v_escalation_caught boolean := false;
BEGIN
  -- Helper: simulate authenticated JWT for farmer 1
  PERFORM set_config('role', 'authenticated', true);
  PERFORM set_config('request.jwt.claim.sub', v_farmer_1::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_farmer_1, 'role', 'authenticated')::text, true);

  -- Test 1: Farmer 1 creates pending booking #1
  v_b1 := public.create_booking_request(
    v_equip_1, v_idem_1, v_slot, 'hourly', 3, true,
    'Rotavation test', 'Ribda', 22.1180, 70.7950, 'Near checkdam', NULL
  );
  ASSERT v_b1.status = 'pending', 'Expected booking 1 to be pending';

  -- Test 2: Idempotency check returns exact same booking ID
  v_b1_dup := public.create_booking_request(
    v_equip_1, v_idem_1, v_slot, 'hourly', 3, true,
    'Rotavation test', 'Ribda', 22.1180, 70.7950, 'Near checkdam', NULL
  );
  ASSERT v_b1_dup.id = v_b1.id, 'Expected idempotent call to return same booking ID';

  -- Test 3: Farmer 2 creates overlapping pending booking #2 (must succeed)
  PERFORM set_config('request.jwt.claim.sub', v_farmer_2::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_farmer_2, 'role', 'authenticated')::text, true);

  v_b2 := public.create_booking_request(
    v_equip_1, v_idem_2, v_slot, 'hourly', 3, false,
    'Overlapping pending test', 'Atkot', 22.0225, 71.1536, NULL, NULL
  );
  ASSERT v_b2.status = 'pending', 'Expected overlapping pending booking 2 to coexist';

  -- Test 4: Farmer 2 cannot read owner_1 private_contacts while only pending
  SELECT count(*) INTO v_contact_count
  FROM public.private_contacts
  WHERE user_id = v_owner_1;
  ASSERT v_contact_count = 0, 'Expected private_contacts to be hidden before acceptance';

  -- Test 5: Farmer 2 cannot escalate own role to admin
  BEGIN
    UPDATE public.profiles SET role = 'admin' WHERE id = v_farmer_2;
  EXCEPTION
    WHEN insufficient_privilege THEN
      v_escalation_caught := true;
  END;
  ASSERT v_escalation_caught, 'Expected role escalation to admin to be blocked';

  -- Test 6: Owner 1 accepts booking #1 (succeeds) and cannot accept overlapping booking #2
  PERFORM set_config('request.jwt.claim.sub', v_owner_1::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_1, 'role', 'authenticated')::text, true);

  v_b1 := public.accept_booking(v_b1.id);
  ASSERT v_b1.status = 'accepted', 'Expected booking 1 to be accepted';

  BEGIN
    PERFORM public.accept_booking(v_b2.id);
  EXCEPTION
    WHEN exclusion_violation THEN
      v_conflict_caught := true;
  END;
  ASSERT v_conflict_caught, 'Expected overlapping accept_booking to raise SLOT_ALREADY_BOOKED (23P01)';

  -- Test 7: A new request cannot be created for a slot that has already been locked.
  PERFORM set_config('request.jwt.claim.sub', v_farmer_2::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_farmer_2, 'role', 'authenticated')::text, true);
  BEGIN
    PERFORM public.create_booking_request(
      v_equip_1, v_idem_3, v_slot, 'hourly', 3, false,
      'Already occupied slot', 'Atkot', 22.0225, 71.1536, NULL, NULL
    );
  EXCEPTION
    WHEN exclusion_violation THEN
      v_request_conflict_caught := true;
  END;
  ASSERT v_request_conflict_caught, 'Expected a new request against an accepted slot to fail';

  -- An owner also cannot add a maintenance block over an accepted booking.
  PERFORM set_config('request.jwt.claim.sub', v_owner_1::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_1, 'role', 'authenticated')::text, true);
  BEGIN
    INSERT INTO public.availability_blocks (equipment_id, time_range, reason)
    VALUES (v_equip_1, v_slot, 'maintenance');
  EXCEPTION
    WHEN exclusion_violation THEN
      v_block_conflict_caught := true;
  END;
  ASSERT v_block_conflict_caught, 'Expected a maintenance block over a locked slot to fail';

  -- Test 8: Once accepted, Farmer 1 can read Owner 1 private_contacts
  PERFORM set_config('request.jwt.claim.sub', v_farmer_1::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_farmer_1, 'role', 'authenticated')::text, true);

  SELECT count(*) INTO v_contact_count
  FROM public.private_contacts
  WHERE user_id = v_owner_1;
  ASSERT v_contact_count = 1, 'Expected private_contacts to unlock after booking acceptance';

  RAISE NOTICE 'ALL KHETRIO DB & RLS INVARIANT TESTS PASSED';
END;
$$;

ROLLBACK;

