-- Migration 0005: Sync booking_code_seq with existing bookings so seeded or manual codes never collide

SELECT setval(
  'public.booking_code_seq',
  GREATEST(
    100000,
    COALESCE(
      (
        SELECT MAX((regexp_match(booking_code, '^KHT-([0-9]+)$'))[1]::bigint)
        FROM public.bookings
      ),
      100000
    )
  ),
  true
);

