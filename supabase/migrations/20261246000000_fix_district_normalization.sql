-- =====================================================================
-- Migration: 20261246000000_fix_district_normalization.sql
-- Description: Fix district name normalization to handle variations like
--              "Karimnagar" vs "Karimnagar District" vs "KARIMNAGAR".
--              This ensures DAO/ADA officers see all records in their district.
-- =====================================================================

-- Update normalize_officer_district_key to strip common suffixes
CREATE OR REPLACE FUNCTION public.normalize_officer_district_key(val text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    -- First normalize with base function (lowercase, remove non-alphanumeric)
    WHEN public.normalize_officer_jurisdiction_key(val) LIKE '%district' THEN
      -- Strip "district" suffix and re-normalize
      public.normalize_officer_jurisdiction_key(
        regexp_replace(val, '\s*district\s*$', '', 'i')
      )
    WHEN public.normalize_officer_jurisdiction_key(val) LIKE '%dist' THEN
      -- Strip "dist" suffix and re-normalize
      public.normalize_officer_jurisdiction_key(
        regexp_replace(val, '\s*dist\.?\s*$', '', 'i')
      )
    ELSE public.normalize_officer_jurisdiction_key(val)
  END;
$$;

-- Also handle known district aliases
CREATE OR REPLACE FUNCTION public.normalize_officer_district_key(val text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  WITH base AS (
    SELECT CASE
      WHEN public.normalize_officer_jurisdiction_key(val) LIKE '%district' THEN
        public.normalize_officer_jurisdiction_key(regexp_replace(val, '\s*district\s*$', '', 'i'))
      WHEN public.normalize_officer_jurisdiction_key(val) LIKE '%dist' THEN
        public.normalize_officer_jurisdiction_key(regexp_replace(val, '\s*dist\.?\s*$', '', 'i'))
      ELSE public.normalize_officer_jurisdiction_key(val)
    END AS key
  )
  SELECT CASE base.key
    WHEN 'kumurambheemasifabad' THEN 'kumurambheemasifabad'
    WHEN 'kumrambheemasifabad' THEN 'kumurambheemasifabad'
    WHEN 'rangareddy' THEN 'rangareddy'
    WHEN 'hanumakonda' THEN 'hanamkonda'
    WHEN 'hanamakonda' THEN 'hanamkonda'
    WHEN 'hanamukonda' THEN 'hanamkonda'
    WHEN 'karimnagar' THEN 'karimnagar'
    WHEN 'karimnagar district' THEN 'karimnagar'
    ELSE base.key
  END
  FROM base;
$$;

-- Verify the function works correctly
DO $$
BEGIN
  -- Test cases
  IF public.normalize_officer_district_key('Karimnagar') != 'karimnagar' THEN
    RAISE EXCEPTION 'normalize_officer_district_key failed for Karimnagar';
  END IF;
  IF public.normalize_officer_district_key('Karimnagar District') != 'karimnagar' THEN
    RAISE EXCEPTION 'normalize_officer_district_key failed for Karimnagar District';
  END IF;
  IF public.normalize_officer_district_key('KARIMNAGAR') != 'karimnagar' THEN
    RAISE EXCEPTION 'normalize_officer_district_key failed for KARIMNAGAR';
  END IF;
  RAISE NOTICE 'District normalization fix applied successfully';
END $$;
