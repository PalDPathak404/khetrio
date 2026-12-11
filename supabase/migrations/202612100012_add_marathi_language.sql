-- Migration 0012: Add Marathi ('mr') to preferred_lang enum and set English ('en') as default

ALTER TYPE public.preferred_lang ADD VALUE IF NOT EXISTS 'mr';

ALTER TABLE public.profiles
  ALTER COLUMN preferred_language SET DEFAULT 'en';
