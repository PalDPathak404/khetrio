-- Migration 0001: Extensions, domain enums, and shared trigger helpers

CREATE SCHEMA IF NOT EXISTS extensions;

CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE TYPE public.user_role AS ENUM (
  'farmer',
  'owner',
  'coordinator',
  'admin'
);

CREATE TYPE public.preferred_lang AS ENUM ('gu', 'hi', 'en');

CREATE TYPE public.equipment_category AS ENUM (
  'tractor',
  'rotavator',
  'cultivator',
  'plough',
  'seed_drill',
  'sprayer',
  'harvester',
  'thresher',
  'laser_leveler',
  'trailer'
);

CREATE TYPE public.equipment_condition AS ENUM ('excellent', 'good', 'fair');

CREATE TYPE public.pricing_unit AS ENUM ('hourly', 'daily', 'per_acre');

CREATE TYPE public.block_reason AS ENUM (
  'maintenance',
  'owner_personal_use',
  'seasonal_off',
  'other'
);

CREATE TYPE public.booking_status AS ENUM (
  'pending',
  'accepted',
  'in_progress',
  'completed',
  'rejected',
  'expired',
  'cancelled_by_farmer',
  'cancelled_by_owner',
  'disputed'
);

CREATE TYPE public.settlement_status AS ENUM (
  'unpaid',
  'cash_settled',
  'upi_settled',
  'disputed'
);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

