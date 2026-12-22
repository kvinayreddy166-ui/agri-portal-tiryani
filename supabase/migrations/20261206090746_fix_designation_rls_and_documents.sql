-- =====================================================================
-- Migration: 20261248000000_fix_designation_rls_and_documents.sql
-- Description:
--   1. Fix broken 20261247 leaks (admin records & NULL officer_id visible
--      statewide to all officers including AEO).
--   2. Add is_elevated_officer(), normalize_officer_designation_role(),
--      is_aeo_officer(), and officer_can_access_scoped_record() so:
--      - Admin & Elevated Officer (agofficetiryani@gmail.com): statewide read
--      - DAO / DNO / ADA: district-wide read (own + district officers/records)
--      - MAO: mandal-only read (own + same district & mandal)
--      - AEO: no officer data access (blocked from officer tables & RPC)
--   3. Fix officer_document_archive SELECT RLS (uses user_id, not officer_id)
--      and officer_cases SELECT RLS so Downloads and Command Center match.
--   4. Add get_accessible_officer_jurisdictions() RPC (no PII) so legacy
--      documents/inspections missing metadata district/mandal still resolve
--      to their owning officer's district/division/mandal.
-- =====================================================================

-- 1. Elevated officer helper (statewide read access)
CREATE OR REPLACE FUNCTION public.is_elevated_officer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    lower(COALESCE((SELECT auth.jwt()) ->> 'email', '')) = 'agofficetiryani@gmail.com',
    FALSE
  );
$$;

-- 2. Normalize designation strings to canonical role codes
CREATE OR REPLACE FUNCTION public.normalize_officer_designation_role(val text)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN upper(trim(coalesce(val, ''))) IN ('AEO', 'AGRICULTURAL EXTENSION OFFICER')
      OR upper(trim(coalesce(val, ''))) LIKE '%AGRICULTURAL EXTENSION OFFICER%' THEN 'AEO'
    WHEN upper(trim(coalesce(val, ''))) IN ('MAO', 'MANDAL AGRICULTURE OFFICER')
      OR upper(trim(coalesce(val, ''))) LIKE '%MANDAL AGRICULTURE OFFICER%' THEN 'MAO'
    WHEN upper(trim(coalesce(val, ''))) IN ('ADA', 'ASST. DIRECTOR OF AGRICULTURE', 'ASSISTANT DIRECTOR OF AGRICULTURE')
      OR upper(trim(coalesce(val, ''))) LIKE '%ASST. DIRECTOR OF AGRICULTURE%'
      OR upper(trim(coalesce(val, ''))) LIKE '%ASSISTANT DIRECTOR OF AGRICULTURE%' THEN 'ADA'
    WHEN upper(trim(coalesce(val, ''))) IN ('DAO', 'DISTRICT AGRICULTURE OFFICER')
      OR upper(trim(coalesce(val, ''))) LIKE '%DISTRICT AGRICULTURE OFFICER%' THEN 'DAO'
    WHEN upper(trim(coalesce(val, ''))) IN ('DNO', 'DISTRICT NODAL OFFICER')
      OR upper(trim(coalesce(val, ''))) LIKE '%DISTRICT NODAL OFFICER%' THEN 'DNO'
    ELSE 'OTHER'
  END;
$$;

-- 3. Helper to detect AEO accounts (excludes portal admin and elevated officer)
CREATE OR REPLACE FUNCTION public.is_aeo_officer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE
    WHEN (SELECT public.is_portal_admin()) OR (SELECT public.is_elevated_officer()) THEN FALSE
    ELSE COALESCE((
      SELECT public.normalize_officer_designation_role(op.designation) = 'AEO'
      FROM public.officer_profiles op
      WHERE op.id = (SELECT auth.uid())
      LIMIT 1
    ), FALSE)
  END;
$$;

-- 4. Scoped jurisdiction access function (checks record district/mandal first,
--    falling back to target officer's profile district/mandal).
CREATE OR REPLACE FUNCTION public.officer_can_access_scoped_record(
  target_officer_id UUID,
  rec_district TEXT DEFAULT NULL,
  rec_mandal TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_current RECORD;
  v_target RECORD;
  v_current_desig TEXT;
  v_eff_district TEXT;
  v_eff_mandal TEXT;
  v_cur_dist_key TEXT;
  v_eff_dist_key TEXT;
  v_cur_mandal_key TEXT;
  v_eff_mandal_key TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  -- Portal admins and elevated officers have statewide read access
  IF (SELECT public.is_portal_admin()) OR (SELECT public.is_elevated_officer()) THEN
    RETURN true;
  END IF;

  -- Get current officer's profile
  SELECT designation, district, division, mandal
  INTO v_current
  FROM public.officer_profiles
  WHERE id = v_uid;

  IF v_current IS NULL THEN
    RETURN false;
  END IF;

  v_current_desig := public.normalize_officer_designation_role(v_current.designation);

  -- AEO: No officer data access
  IF v_current_desig = 'AEO' THEN
    RETURN false;
  END IF;

  -- Non-AEO officers can always read their own records
  IF target_officer_id = v_uid THEN
    RETURN true;
  END IF;

  -- Resolve target officer profile when available
  IF target_officer_id IS NOT NULL THEN
    SELECT district, division, mandal
    INTO v_target
    FROM public.officer_profiles
    WHERE id = target_officer_id;
  END IF;

  v_eff_district := COALESCE(NULLIF(trim(rec_district), ''), v_target.district, '');
  v_eff_mandal := COALESCE(NULLIF(trim(rec_mandal), ''), v_target.mandal, '');

  v_cur_dist_key := public.normalize_officer_district_key(v_current.district);
  v_eff_dist_key := public.normalize_officer_district_key(v_eff_district);

  IF v_cur_dist_key = '' OR v_eff_dist_key = '' THEN
    RETURN false;
  END IF;

  -- DAO / DNO / ADA: District-wide access
  IF v_current_desig IN ('DAO', 'DNO', 'ADA') THEN
    RETURN v_cur_dist_key = v_eff_dist_key;
  END IF;

  -- MAO: Mandal-only access (same district and same mandal)
  IF v_current_desig = 'MAO' THEN
    v_cur_mandal_key := public.normalize_officer_jurisdiction_key(
      regexp_replace(coalesce(v_current.mandal, ''), '\s*\(?\s*mandal\s*\)?\s*$', '', 'i')
    );
    v_eff_mandal_key := public.normalize_officer_jurisdiction_key(
      regexp_replace(coalesce(v_eff_mandal, ''), '\s*\(?\s*mandal\s*\)?\s*$', '', 'i')
    );
    IF v_cur_mandal_key = '' OR v_eff_mandal_key = '' OR v_eff_mandal_key = 'districthq' THEN
      RETURN false;
    END IF;
    RETURN v_cur_dist_key = v_eff_dist_key AND v_cur_mandal_key = v_eff_mandal_key;
  END IF;

  RETURN false;
END;
$$;

-- Keep legacy 1-arg wrapper consistent
CREATE OR REPLACE FUNCTION public.officer_can_access_records(target_officer_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.officer_can_access_scoped_record(target_officer_id, NULL, NULL);
$$;

-- 5. Safe RPC exposing ONLY (officer_id, district, division, mandal) for
--    accessible officers (no PII), enabling frontend fallback resolution for
--    legacy inspections and documents that lack district/mandal in JSON.
CREATE OR REPLACE FUNCTION public.get_accessible_officer_jurisdictions()
RETURNS TABLE (
  officer_id UUID,
  district TEXT,
  division TEXT,
  mandal TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RETURN;
  END IF;

  IF (SELECT public.is_aeo_officer()) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    op.id AS officer_id,
    coalesce(op.district, '')::text AS district,
    coalesce(op.division, '')::text AS division,
    coalesce(op.mandal, '')::text AS mandal
  FROM public.officer_profiles op
  WHERE (SELECT public.is_portal_admin())
     OR (SELECT public.is_elevated_officer())
     OR (SELECT public.officer_can_access_scoped_record(op.id, op.district, op.mandal));
END;
$$;

-- 6. Fix RLS SELECT policies across all officer tables

-- officer_statutory_orders
DROP POLICY IF EXISTS "Officers can read own or jurisdiction statutory orders" ON public.officer_statutory_orders;
CREATE POLICY "Officers can read own or jurisdiction statutory orders"
  ON public.officer_statutory_orders FOR SELECT
  TO authenticated
  USING (
    (NOT (SELECT public.is_aeo_officer()))
    AND (
      (SELECT auth.uid()) = officer_id
      OR (SELECT public.is_portal_admin())
      OR (SELECT public.is_elevated_officer())
      OR (SELECT public.officer_can_access_scoped_record(
        officer_id,
        COALESCE(
          NULLIF(trim(district), ''),
          NULLIF(trim(payload_json->>'district'), ''),
          NULLIF(trim(payload_json->'payload'->>'district'), '')
        ),
        COALESCE(
          NULLIF(trim(mandal), ''),
          NULLIF(trim(payload_json->>'mandal'), ''),
          NULLIF(trim(payload_json->'payload'->>'mandal'), '')
        )
      ))
    )
  );

-- officer_inspections
DROP POLICY IF EXISTS "Officers can read own or jurisdiction inspections" ON public.officer_inspections;
CREATE POLICY "Officers can read own or jurisdiction inspections"
  ON public.officer_inspections FOR SELECT
  TO authenticated
  USING (
    (NOT (SELECT public.is_aeo_officer()))
    AND (
      (SELECT auth.uid()) = officer_id
      OR (SELECT public.is_portal_admin())
      OR (SELECT public.is_elevated_officer())
      OR (SELECT public.officer_can_access_scoped_record(
        officer_id,
        COALESCE(
          NULLIF(trim(findings_json->>'district'), ''),
          NULLIF(trim(findings_json->'form'->>'district'), '')
        ),
        COALESCE(
          NULLIF(trim(findings_json->>'mandal'), ''),
          NULLIF(trim(findings_json->'form'->>'mandal'), '')
        )
      ))
    )
  );

-- officer_samples
DROP POLICY IF EXISTS "Officers can manage their own sampling memos" ON public.officer_samples;
DROP POLICY IF EXISTS "Officers can read own or jurisdiction samples" ON public.officer_samples;
CREATE POLICY "Officers can read own or jurisdiction samples"
  ON public.officer_samples FOR SELECT
  TO authenticated
  USING (
    (NOT (SELECT public.is_aeo_officer()))
    AND (
      (SELECT auth.uid()) = officer_id
      OR (SELECT public.is_portal_admin())
      OR (SELECT public.is_elevated_officer())
      OR (SELECT public.officer_can_access_scoped_record(
        officer_id,
        COALESCE(
          NULLIF(trim(covering_letter_json->>'district'), ''),
          NULLIF(trim(covering_letter_json->'payload'->>'district'), '')
        ),
        COALESCE(
          NULLIF(trim(covering_letter_json->>'mandal'), ''),
          NULLIF(trim(covering_letter_json->'payload'->>'mandal'), '')
        )
      ))
    )
  );

-- officer_cases (keep write policy on owner/admin, expand SELECT for jurisdiction + elevated)
DROP POLICY IF EXISTS "Officers can manage their own cases" ON public.officer_cases;
DROP POLICY IF EXISTS "Officers can read own or jurisdiction cases" ON public.officer_cases;
CREATE POLICY "Officers can read own or jurisdiction cases"
  ON public.officer_cases FOR SELECT
  TO authenticated
  USING (
    (NOT (SELECT public.is_aeo_officer()))
    AND (
      (SELECT auth.uid()) = officer_id
      OR (SELECT public.is_portal_admin())
      OR (SELECT public.is_elevated_officer())
      OR (SELECT public.officer_can_access_scoped_record(officer_id, NULL, NULL))
    )
  );

DROP POLICY IF EXISTS "Officers can insert their own cases" ON public.officer_cases;
CREATE POLICY "Officers can insert their own cases"
  ON public.officer_cases FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

DROP POLICY IF EXISTS "Officers can update their own cases" ON public.officer_cases;
CREATE POLICY "Officers can update their own cases"
  ON public.officer_cases FOR UPDATE
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  )
  WITH CHECK (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

DROP POLICY IF EXISTS "Officers can delete their own cases" ON public.officer_cases;
CREATE POLICY "Officers can delete their own cases"
  ON public.officer_cases FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

-- officer_document_archive (uses user_id, NOT officer_id!)
-- Note: AEOs are blocked from reading statutory officer docs (tour_diary own-doc check preserved for TourDiary export dedupe).
DROP POLICY IF EXISTS "Officers can read their own archived documents" ON public.officer_document_archive;
DROP POLICY IF EXISTS "Officers can read own or jurisdiction documents" ON public.officer_document_archive;
CREATE POLICY "Officers can read own or jurisdiction documents"
  ON public.officer_document_archive FOR SELECT
  TO authenticated
  USING (
    (
      (NOT (SELECT public.is_aeo_officer()))
      OR document_category = 'tour_diary'
    )
    AND (
      (SELECT auth.uid()) = user_id
      OR (SELECT public.is_portal_admin())
      OR (SELECT public.is_elevated_officer())
      OR (SELECT public.officer_can_access_scoped_record(
        user_id,
        COALESCE(
          NULLIF(trim(metadata_json->>'district'), ''),
          NULLIF(trim(metadata_json->'payload'->>'district'), '')
        ),
        COALESCE(
          NULLIF(trim(metadata_json->>'mandal'), ''),
          NULLIF(trim(metadata_json->'payload'->>'mandal'), '')
        )
      ))
    )
  );
