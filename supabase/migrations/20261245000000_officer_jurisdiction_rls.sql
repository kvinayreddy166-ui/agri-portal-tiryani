-- =====================================================================
-- Migration: 20261245000000_officer_jurisdiction_rls.sql
-- Description: Enable jurisdiction-based read access for Officer Command Center.
--              DAO/ADA see all officer records in their district.
--              MAO sees officer records in their mandal.
--              AEO sees no officer records.
--              Admins retain full access.
-- =====================================================================

-- 1. Function: Determine if current officer can access another officer's records
CREATE OR REPLACE FUNCTION public.officer_can_access_records(target_officer_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_current RECORD;
  v_target RECORD;
  v_current_desig TEXT;
BEGIN
  -- Portal admins always have access
  IF (SELECT public.is_portal_admin()) THEN
    RETURN true;
  END IF;

  -- Get current user's officer profile
  SELECT designation, district, division, mandal, assigned_cluster
  INTO v_current
  FROM public.officer_profiles
  WHERE id = auth.uid();

  IF v_current IS NULL THEN
    RETURN false;
  END IF;

  -- Same officer always has access to own records
  IF target_officer_id = auth.uid() THEN
    RETURN true;
  END IF;

  -- Get target officer's profile
  SELECT designation, district, division, mandal, assigned_cluster
  INTO v_target
  FROM public.officer_profiles
  WHERE id = target_officer_id;

  IF v_target IS NULL THEN
    RETURN false;
  END IF;

  v_current_desig := upper(trim(coalesce(v_current.designation, '')));

  -- DAO/DNO: Can access all officers in their district
  IF v_current_desig IN ('DAO', 'DNO') THEN
    RETURN public.normalize_officer_district_key(v_current.district) =
           public.normalize_officer_district_key(v_target.district);
  END IF;

  -- ADA: Can access all officers in their district
  IF v_current_desig = 'ADA' THEN
    RETURN public.normalize_officer_district_key(v_current.district) =
           public.normalize_officer_district_key(v_target.district);
  END IF;

  -- MAO: Can access officers in their mandal (same district + mandal)
  IF v_current_desig = 'MAO' THEN
    RETURN public.normalize_officer_district_key(v_current.district) =
           public.normalize_officer_district_key(v_target.district)
       AND public.normalize_officer_jurisdiction_key(v_current.mandal) =
           public.normalize_officer_jurisdiction_key(v_target.mandal);
  END IF;

  -- AEO: No access to officer records
  IF v_current_desig = 'AEO' THEN
    RETURN false;
  END IF;

  RETURN false;
END;
$$;

-- 2. Update RLS policies for officer_statutory_orders
-- SELECT: own records + jurisdiction records + admin
DROP POLICY IF EXISTS "Officers can read own or jurisdiction statutory orders" ON public.officer_statutory_orders;
CREATE POLICY "Officers can read own or jurisdiction statutory orders"
  ON public.officer_statutory_orders FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
    OR (SELECT public.officer_can_access_records(officer_id))
  );

-- INSERT/UPDATE/DELETE: own records + admin only (no cross-officer writes)
DROP POLICY IF EXISTS "Officers can manage their own statutory orders" ON public.officer_statutory_orders;
CREATE POLICY "Officers can manage their own statutory orders"
  ON public.officer_statutory_orders FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

DROP POLICY IF EXISTS "Officers can update their own statutory orders" ON public.officer_statutory_orders;
CREATE POLICY "Officers can update their own statutory orders"
  ON public.officer_statutory_orders FOR UPDATE
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  )
  WITH CHECK (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

DROP POLICY IF EXISTS "Officers can delete their own statutory orders" ON public.officer_statutory_orders;
CREATE POLICY "Officers can delete their own statutory orders"
  ON public.officer_statutory_orders FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

-- 3. Update RLS policies for officer_inspections
DROP POLICY IF EXISTS "Officers can read own or jurisdiction inspections" ON public.officer_inspections;
CREATE POLICY "Officers can read own or jurisdiction inspections"
  ON public.officer_inspections FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
    OR (SELECT public.officer_can_access_records(officer_id))
  );

DROP POLICY IF EXISTS "Officers can manage their own inspections" ON public.officer_inspections;
CREATE POLICY "Officers can manage their own inspections"
  ON public.officer_inspections FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

DROP POLICY IF EXISTS "Officers can update their own inspections" ON public.officer_inspections;
CREATE POLICY "Officers can update their own inspections"
  ON public.officer_inspections FOR UPDATE
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  )
  WITH CHECK (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

DROP POLICY IF EXISTS "Officers can delete their own inspections" ON public.officer_inspections;
CREATE POLICY "Officers can delete their own inspections"
  ON public.officer_inspections FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

-- 4. Update RLS policies for officer_samples
DROP POLICY IF EXISTS "Officers can read own or jurisdiction samples" ON public.officer_samples;
CREATE POLICY "Officers can read own or jurisdiction samples"
  ON public.officer_samples FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
    OR (SELECT public.officer_can_access_records(officer_id))
  );

DROP POLICY IF EXISTS "Officers can manage their own samples" ON public.officer_samples;
CREATE POLICY "Officers can manage their own samples"
  ON public.officer_samples FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

DROP POLICY IF EXISTS "Officers can update their own samples" ON public.officer_samples;
CREATE POLICY "Officers can update their own samples"
  ON public.officer_samples FOR UPDATE
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  )
  WITH CHECK (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

DROP POLICY IF EXISTS "Officers can delete their own samples" ON public.officer_samples;
CREATE POLICY "Officers can delete their own samples"
  ON public.officer_samples FOR DELETE
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
  );

-- 5. Update RLS policies for officer_document_archive (if it has officer_id)
-- Check if officer_document_archive has officer_id column
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'officer_document_archive'
      AND column_name = 'officer_id'
  ) THEN
    EXECUTE 'DROP POLICY IF EXISTS "Officers can read own or jurisdiction documents" ON public.officer_document_archive';
    EXECUTE 'CREATE POLICY "Officers can read own or jurisdiction documents"
      ON public.officer_document_archive FOR SELECT
      TO authenticated
      USING (
        (SELECT auth.uid()) = officer_id
        OR (SELECT public.is_portal_admin())
        OR (SELECT public.officer_can_access_records(officer_id))
      )';
  END IF;
END $$;
