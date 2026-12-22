-- =====================================================================
-- Migration: 20261249000000_normalize_sirikonda_mandal.sql
-- Description:
--   1. Update normalize_officer_jurisdiction_key() so 'Sirkonda' and
--      'Sirikonda' canonicalize to 'sirikonda' in RLS checks.
--   2. Normalize stored Nizamabad 'Sirkonda' values to 'Sirikonda' across
--      officer_profiles, officer_statutory_orders, officer_inspections,
--      officer_samples, and officer_document_archive.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.normalize_officer_jurisdiction_key(val text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $$
  SELECT CASE
    WHEN lower(
      regexp_replace(
        regexp_replace(trim(coalesce(val, '')), '\s*\(?\s*mandal\s*\)?\s*$', '', 'i'),
        '[^a-zA-Z0-9]+',
        '',
        'g'
      )
    ) = 'sirkonda' THEN 'sirikonda'
    ELSE lower(
      regexp_replace(
        regexp_replace(trim(coalesce(val, '')), '\s*\(?\s*mandal\s*\)?\s*$', '', 'i'),
        '[^a-zA-Z0-9]+',
        '',
        'g'
      )
    )
  END;
$$;

-- 1. officer_profiles
UPDATE public.officer_profiles
SET mandal = 'Sirikonda'
WHERE lower(trim(coalesce(mandal, ''))) = 'sirkonda';

-- 2. officer_statutory_orders
UPDATE public.officer_statutory_orders
SET mandal = 'Sirikonda'
WHERE lower(trim(coalesce(mandal, ''))) = 'sirkonda';

UPDATE public.officer_statutory_orders
SET payload_json = jsonb_set(payload_json, '{mandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(payload_json->>'mandal', ''))) = 'sirkonda';

UPDATE public.officer_statutory_orders
SET payload_json = jsonb_set(payload_json, '{manualMandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(payload_json->>'manualMandal', ''))) = 'sirkonda';

UPDATE public.officer_statutory_orders
SET payload_json = jsonb_set(payload_json, '{payload,mandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(payload_json->'payload'->>'mandal', ''))) = 'sirkonda';

-- 3. officer_inspections
UPDATE public.officer_inspections
SET findings_json = jsonb_set(findings_json, '{mandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(findings_json->>'mandal', ''))) = 'sirkonda';

UPDATE public.officer_inspections
SET findings_json = jsonb_set(findings_json, '{manualMandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(findings_json->>'manualMandal', ''))) = 'sirkonda';

UPDATE public.officer_inspections
SET findings_json = jsonb_set(findings_json, '{form,mandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(findings_json->'form'->>'mandal', ''))) = 'sirkonda';

-- 4. officer_samples
UPDATE public.officer_samples
SET covering_letter_json = jsonb_set(covering_letter_json, '{mandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(covering_letter_json->>'mandal', ''))) = 'sirkonda';

UPDATE public.officer_samples
SET covering_letter_json = jsonb_set(covering_letter_json, '{manualMandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(covering_letter_json->>'manualMandal', ''))) = 'sirkonda';

UPDATE public.officer_samples
SET covering_letter_json = jsonb_set(covering_letter_json, '{payload,mandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(covering_letter_json->'payload'->>'mandal', ''))) = 'sirkonda';

-- 5. officer_document_archive
UPDATE public.officer_document_archive
SET metadata_json = jsonb_set(metadata_json, '{mandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(metadata_json->>'mandal', ''))) = 'sirkonda';

UPDATE public.officer_document_archive
SET metadata_json = jsonb_set(metadata_json, '{manualMandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(metadata_json->>'manualMandal', ''))) = 'sirkonda';

UPDATE public.officer_document_archive
SET metadata_json = jsonb_set(metadata_json, '{payload,mandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(metadata_json->'payload'->>'mandal', ''))) = 'sirkonda';

UPDATE public.officer_statutory_orders
SET payload_json = jsonb_set(payload_json, '{payload,manualMandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(payload_json->'payload'->>'manualMandal', ''))) = 'sirkonda';

UPDATE public.officer_samples
SET covering_letter_json = jsonb_set(covering_letter_json, '{payload,manualMandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(covering_letter_json->'payload'->>'manualMandal', ''))) = 'sirkonda';

UPDATE public.officer_document_archive
SET metadata_json = jsonb_set(metadata_json, '{payload,manualMandal}', '"Sirikonda"'::jsonb, false)
WHERE lower(trim(coalesce(metadata_json->'payload'->>'manualMandal', ''))) = 'sirkonda';

