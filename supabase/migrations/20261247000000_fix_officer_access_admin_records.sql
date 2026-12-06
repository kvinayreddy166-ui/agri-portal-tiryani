-- =====================================================================
-- Migration: 20261247000000_fix_officer_access_admin_records.sql
-- Description: Fix officer_can_access_records to handle admin-created records
--              and records from officers without profiles.
--              Ensures DAO/ADA see all district records including admin's.
-- =====================================================================

-- Update officer_can_access_records to handle edge cases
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
  v_admin_id UUID;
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

  -- Get admin user ID (k.vinayreddy166@gmail.com)
  SELECT id INTO v_admin_id
  FROM auth.users
  WHERE email = 'k.vinayreddy166@gmail.com'
  LIMIT 1;

  -- If target is admin user, allow access (admin records visible to all officers)
  IF v_admin_id IS NOT NULL AND target_officer_id = v_admin_id THEN
    RETURN true;
  END IF;

  -- Get target officer's profile
  SELECT designation, district, division, mandal, assigned_cluster
  INTO v_target
  FROM public.officer_profiles
  WHERE id = target_officer_id;

  -- If target officer has no profile, allow access (legacy/admin records)
  -- Frontend filtering will still apply jurisdiction restrictions
  IF v_target IS NULL THEN
    RETURN true;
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

-- Also update the RLS policies to include a fallback for records with NULL officer_id
-- (some legacy records might not have officer_id set)

-- For officer_statutory_orders
DROP POLICY IF EXISTS "Officers can read own or jurisdiction statutory orders" ON public.officer_statutory_orders;
CREATE POLICY "Officers can read own or jurisdiction statutory orders"
  ON public.officer_statutory_orders FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
    OR officer_id IS NULL
    OR (SELECT public.officer_can_access_records(officer_id))
  );

-- For officer_inspections
DROP POLICY IF EXISTS "Officers can read own or jurisdiction inspections" ON public.officer_inspections;
CREATE POLICY "Officers can read own or jurisdiction inspections"
  ON public.officer_inspections FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
    OR officer_id IS NULL
    OR (SELECT public.officer_can_access_records(officer_id))
  );

-- For officer_samples
DROP POLICY IF EXISTS "Officers can read own or jurisdiction samples" ON public.officer_samples;
CREATE POLICY "Officers can read own or jurisdiction samples"
  ON public.officer_samples FOR SELECT
  TO authenticated
  USING (
    (SELECT auth.uid()) = officer_id
    OR (SELECT public.is_portal_admin())
    OR officer_id IS NULL
    OR (SELECT public.officer_can_access_records(officer_id))
  );
