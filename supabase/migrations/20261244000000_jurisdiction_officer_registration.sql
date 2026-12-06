-- Migration: Jurisdiction-Based Officer Registration, Duplicate Prevention,
-- Approval Workflow, Transfer/Replacement History, and Post Assignment Register.
-- Preserves all existing officer_profiles rows, user IDs, and existing RLS policies.

-- 1. Extend officer_profiles safely (additive columns only)
ALTER TABLE public.officer_profiles
  ADD COLUMN IF NOT EXISTS assigned_cluster text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by uuid,
  ADD COLUMN IF NOT EXISTS rejection_reason text;

-- Expand status check to include pending, rejected, inactive alongside active, suspended
ALTER TABLE public.officer_profiles
  DROP CONSTRAINT IF EXISTS officer_profiles_status_check;

ALTER TABLE public.officer_profiles
  ADD CONSTRAINT officer_profiles_status_check
  CHECK (status = ANY (ARRAY['active'::text, 'pending'::text, 'rejected'::text, 'inactive'::text, 'suspended'::text]));

-- 2. Registration & Transfer History Table (immutable audit log)
CREATE TABLE IF NOT EXISTS public.officer_registration_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  officer_id uuid NOT NULL REFERENCES public.officer_profiles(id) ON DELETE CASCADE,
  action text NOT NULL,
  previous_district text,
  previous_division text,
  previous_mandal text,
  previous_designation text,
  previous_cluster text,
  previous_status text,
  new_district text,
  new_division text,
  new_mandal text,
  new_designation text,
  new_cluster text,
  new_status text,
  reason text,
  performed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_officer_reg_history_officer_id
  ON public.officer_registration_history(officer_id, created_at DESC);

ALTER TABLE public.officer_registration_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read all officer history or officers read own" ON public.officer_registration_history;
CREATE POLICY "Admins can read all officer history or officers read own"
  ON public.officer_registration_history
  FOR SELECT
  USING (officer_id = (SELECT auth.uid()) OR (SELECT is_portal_admin()));

DROP POLICY IF EXISTS "Admins can insert officer history" ON public.officer_registration_history;
CREATE POLICY "Admins can insert officer history"
  ON public.officer_registration_history
  FOR INSERT
  WITH CHECK ((SELECT is_portal_admin()) OR officer_id = (SELECT auth.uid()));

-- 3. Post Vacancy / Officer Assignment Register
CREATE TABLE IF NOT EXISTS public.officer_post_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  district text NOT NULL,
  division text NOT NULL DEFAULT '',
  mandal text NOT NULL DEFAULT '',
  designation text NOT NULL,
  assigned_cluster text NOT NULL DEFAULT '',
  assigned_officer_id uuid REFERENCES public.officer_profiles(id) ON DELETE SET NULL,
  post_status text NOT NULL DEFAULT 'occupied' CHECK (post_status = ANY (ARRAY['occupied'::text, 'vacant'::text])),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_officer_post_assignments_key
  ON public.officer_post_assignments (
    lower(regexp_replace(trim(district), '\s+', ' ', 'g')),
    lower(regexp_replace(trim(division), '\s+', ' ', 'g')),
    lower(regexp_replace(trim(mandal), '\s+', ' ', 'g')),
    upper(trim(designation)),
    lower(regexp_replace(trim(assigned_cluster), '\s+', ' ', 'g'))
  );

ALTER TABLE public.officer_post_assignments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read post assignments" ON public.officer_post_assignments;
CREATE POLICY "Anyone can read post assignments"
  ON public.officer_post_assignments
  FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Admins can manage post assignments" ON public.officer_post_assignments;
CREATE POLICY "Admins can manage post assignments"
  ON public.officer_post_assignments
  FOR ALL
  USING ((SELECT is_portal_admin()))
  WITH CHECK ((SELECT is_portal_admin()));

-- Non-destructive seed of existing active officers into officer_post_assignments
INSERT INTO public.officer_post_assignments (
  district, division, mandal, designation, assigned_cluster, assigned_officer_id, post_status
)
SELECT DISTINCT ON (
  lower(regexp_replace(trim(district), '\s+', ' ', 'g')),
  lower(regexp_replace(trim(coalesce(division, '')), '\s+', ' ', 'g')),
  lower(regexp_replace(trim(mandal), '\s+', ' ', 'g')),
  upper(trim(designation)),
  lower(regexp_replace(trim(coalesce(assigned_cluster, '')), '\s+', ' ', 'g'))
)
  trim(district),
  trim(coalesce(division, '')),
  trim(mandal),
  upper(trim(designation)),
  trim(coalesce(assigned_cluster, '')),
  id,
  'occupied'
FROM public.officer_profiles
WHERE status = 'active'
ORDER BY
  lower(regexp_replace(trim(district), '\s+', ' ', 'g')),
  lower(regexp_replace(trim(coalesce(division, '')), '\s+', ' ', 'g')),
  lower(regexp_replace(trim(mandal), '\s+', ' ', 'g')),
  upper(trim(designation)),
  lower(regexp_replace(trim(coalesce(assigned_cluster, '')), '\s+', ' ', 'g')),
  created_at ASC
ON CONFLICT DO NOTHING;

-- 4. Normalization helpers for jurisdiction duplicate checking
CREATE OR REPLACE FUNCTION public.normalize_officer_jurisdiction_key(val text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT lower(regexp_replace(trim(coalesce(val, '')), '[^a-zA-Z0-9]+', '', 'g'));
$$;

CREATE OR REPLACE FUNCTION public.normalize_officer_district_key(val text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE public.normalize_officer_jurisdiction_key(val)
    WHEN 'kumurambheemasifabad' THEN 'kumurambheemasifabad'
    WHEN 'kumrambheemasifabad' THEN 'kumurambheemasifabad'
    WHEN 'rangareddy' THEN 'rangareddy'
    WHEN 'hanumakonda' THEN 'hanamkonda'
    WHEN 'hanamakonda' THEN 'hanamkonda'
    WHEN 'hanamukonda' THEN 'hanamkonda'
    ELSE public.normalize_officer_jurisdiction_key(val)
  END;
$$;

-- 5. Server-side Duplicate Check RPC (usable from signup, Edge Function, and Admin UI)
CREATE OR REPLACE FUNCTION public.check_officer_jurisdiction_duplicate(
  p_district text,
  p_division text DEFAULT '',
  p_mandal text DEFAULT '',
  p_designation text DEFAULT '',
  p_cluster text DEFAULT '',
  p_exclude_officer_id uuid DEFAULT NULL
)
RETURNS TABLE (
  is_duplicate boolean,
  conflicting_officer_id uuid,
  conflicting_officer_name text,
  conflicting_status text,
  message text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_dist text := public.normalize_officer_district_key(p_district);
  v_div text := public.normalize_officer_jurisdiction_key(p_division);
  v_mandal text := public.normalize_officer_jurisdiction_key(p_mandal);
  v_desig text := upper(trim(coalesce(p_designation, '')));
  v_cluster text := public.normalize_officer_jurisdiction_key(p_cluster);
  v_conflict record;
BEGIN
  IF v_desig = 'AEO' THEN
    IF v_cluster = '' THEN
      RETURN QUERY SELECT
        false,
        NULL::uuid,
        NULL::text,
        NULL::text,
        'Assigned Cluster is required for AEO registration.'::text;
      RETURN;
    END IF;
    SELECT op.id, op.full_name, op.status
    INTO v_conflict
    FROM public.officer_profiles op
    WHERE op.id IS DISTINCT FROM p_exclude_officer_id
      AND op.status IN ('active', 'pending')
      AND upper(trim(op.designation)) = 'AEO'
      AND public.normalize_officer_district_key(op.district) = v_dist
      AND public.normalize_officer_jurisdiction_key(op.mandal) = v_mandal
      AND public.normalize_officer_jurisdiction_key(op.assigned_cluster) = v_cluster
    ORDER BY (op.status = 'active') DESC, op.created_at ASC
    LIMIT 1;
  ELSIF v_desig = 'MAO' THEN
    SELECT op.id, op.full_name, op.status
    INTO v_conflict
    FROM public.officer_profiles op
    WHERE op.id IS DISTINCT FROM p_exclude_officer_id
      AND op.status IN ('active', 'pending')
      AND upper(trim(op.designation)) = 'MAO'
      AND public.normalize_officer_district_key(op.district) = v_dist
      AND public.normalize_officer_jurisdiction_key(op.mandal) = v_mandal
    ORDER BY (op.status = 'active') DESC, op.created_at ASC
    LIMIT 1;
  ELSIF v_desig = 'ADA' THEN
    SELECT op.id, op.full_name, op.status
    INTO v_conflict
    FROM public.officer_profiles op
    WHERE op.id IS DISTINCT FROM p_exclude_officer_id
      AND op.status IN ('active', 'pending')
      AND upper(trim(op.designation)) = 'ADA'
      AND public.normalize_officer_district_key(op.district) = v_dist
      AND (
        v_div = ''
        OR public.normalize_officer_jurisdiction_key(op.division) = v_div
      )
    ORDER BY (op.status = 'active') DESC, op.created_at ASC
    LIMIT 1;
  ELSIF v_desig IN ('DAO', 'DNO') THEN
    SELECT op.id, op.full_name, op.status
    INTO v_conflict
    FROM public.officer_profiles op
    WHERE op.id IS DISTINCT FROM p_exclude_officer_id
      AND op.status IN ('active', 'pending')
      AND upper(trim(op.designation)) = v_desig
      AND public.normalize_officer_district_key(op.district) = v_dist
    ORDER BY (op.status = 'active') DESC, op.created_at ASC
    LIMIT 1;
  ELSE
    SELECT op.id, op.full_name, op.status
    INTO v_conflict
    FROM public.officer_profiles op
    WHERE op.id IS DISTINCT FROM p_exclude_officer_id
      AND op.status IN ('active', 'pending')
      AND upper(trim(op.designation)) = v_desig
      AND public.normalize_officer_district_key(op.district) = v_dist
      AND public.normalize_officer_jurisdiction_key(op.mandal) = v_mandal
      AND public.normalize_officer_jurisdiction_key(op.assigned_cluster) = v_cluster
    ORDER BY (op.status = 'active') DESC, op.created_at ASC
    LIMIT 1;
  END IF;

  IF v_conflict.id IS NOT NULL THEN
    RETURN QUERY SELECT
      true,
      v_conflict.id,
      v_conflict.full_name,
      v_conflict.status,
      'An officer is already registered for this designation and jurisdiction. Please contact the AGRONIX Administrator.'::text;
  ELSE
    RETURN QUERY SELECT false, NULL::uuid, NULL::text, NULL::text, ''::text;
  END IF;
END;
$$;

-- 6. Race-condition-safe trigger on officer_profiles
-- Only checks on new INSERTs (active/pending) or UPDATEs that activate/change
-- jurisdiction/designation/cluster, so all existing rows remain intact.
CREATE OR REPLACE FUNCTION public.trg_officer_profiles_jurisdiction_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_desig text := upper(trim(coalesce(NEW.designation, '')));
  v_lock_key text;
  v_dup record;
BEGIN
  IF NEW.status NOT IN ('active', 'pending') THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.status = OLD.status
       AND public.normalize_officer_district_key(NEW.district) = public.normalize_officer_district_key(OLD.district)
       AND public.normalize_officer_jurisdiction_key(NEW.division) = public.normalize_officer_jurisdiction_key(OLD.division)
       AND public.normalize_officer_jurisdiction_key(NEW.mandal) = public.normalize_officer_jurisdiction_key(OLD.mandal)
       AND upper(trim(coalesce(NEW.designation, ''))) = upper(trim(coalesce(OLD.designation, '')))
       AND public.normalize_officer_jurisdiction_key(NEW.assigned_cluster) = public.normalize_officer_jurisdiction_key(OLD.assigned_cluster)
    THEN
      RETURN NEW;
    END IF;
  END IF;

  v_lock_key := concat_ws(
    '|',
    v_desig,
    public.normalize_officer_district_key(NEW.district),
    CASE WHEN v_desig = 'ADA' THEN public.normalize_officer_jurisdiction_key(NEW.division)
         WHEN v_desig IN ('DAO', 'DNO') THEN ''
         ELSE public.normalize_officer_jurisdiction_key(NEW.mandal)
    END,
    CASE WHEN v_desig = 'AEO' THEN public.normalize_officer_jurisdiction_key(NEW.assigned_cluster) ELSE '' END
  );

  PERFORM pg_advisory_xact_lock(hashtext(v_lock_key));

  SELECT *
  INTO v_dup
  FROM public.check_officer_jurisdiction_duplicate(
    NEW.district,
    NEW.division,
    NEW.mandal,
    NEW.designation,
    NEW.assigned_cluster,
    NEW.id
  );

  IF v_dup.is_duplicate THEN
    RAISE EXCEPTION '%', v_dup.message USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_officer_profiles_jurisdiction_guard ON public.officer_profiles;
CREATE TRIGGER trg_officer_profiles_jurisdiction_guard
  BEFORE INSERT OR UPDATE ON public.officer_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_officer_profiles_jurisdiction_guard();

-- 7. Admin RPC: Approve or Reject Pending Registration
CREATE OR REPLACE FUNCTION public.review_officer_registration(
  p_officer_id uuid,
  p_decision text,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_officer public.officer_profiles%ROWTYPE;
  v_new_status text;
BEGIN
  IF NOT (SELECT is_portal_admin()) THEN
    RAISE EXCEPTION 'Only portal administrators can review registrations.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_officer FROM public.officer_profiles WHERE id = p_officer_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Officer profile not found.');
  END IF;

  IF p_decision = 'approve' THEN
    v_new_status := 'active';
    UPDATE public.officer_profiles
    SET status = 'active',
        approved_at = now(),
        approved_by = (SELECT auth.uid()),
        rejection_reason = NULL,
        updated_at = now()
    WHERE id = p_officer_id;

    INSERT INTO public.officer_post_assignments (
      district, division, mandal, designation, assigned_cluster, assigned_officer_id, post_status
    ) VALUES (
      v_officer.district,
      coalesce(v_officer.division, ''),
      v_officer.mandal,
      upper(trim(v_officer.designation)),
      coalesce(v_officer.assigned_cluster, ''),
      p_officer_id,
      'occupied'
    )
    ON CONFLICT (
      lower(regexp_replace(trim(district), '\s+', ' ', 'g')),
      lower(regexp_replace(trim(division), '\s+', ' ', 'g')),
      lower(regexp_replace(trim(mandal), '\s+', ' ', 'g')),
      upper(trim(designation)),
      lower(regexp_replace(trim(assigned_cluster), '\s+', ' ', 'g'))
    )
    DO UPDATE SET
      assigned_officer_id = p_officer_id,
      post_status = 'occupied',
      updated_at = now();
  ELSIF p_decision = 'reject' THEN
    v_new_status := 'rejected';
    UPDATE public.officer_profiles
    SET status = 'rejected',
        rejection_reason = p_reason,
        updated_at = now()
    WHERE id = p_officer_id;
  ELSE
    RETURN jsonb_build_object('success', false, 'error', 'Invalid decision. Use approve or reject.');
  END IF;

  INSERT INTO public.officer_registration_history (
    officer_id, action,
    previous_district, previous_division, previous_mandal, previous_designation, previous_cluster, previous_status,
    new_district, new_division, new_mandal, new_designation, new_cluster, new_status,
    reason, performed_by
  ) VALUES (
    p_officer_id, p_decision,
    v_officer.district, v_officer.division, v_officer.mandal, v_officer.designation, v_officer.assigned_cluster, v_officer.status,
    v_officer.district, v_officer.division, v_officer.mandal, v_officer.designation, v_officer.assigned_cluster, v_new_status,
    p_reason, (SELECT auth.uid())
  );

  RETURN jsonb_build_object('success', true, 'status', v_new_status);
END;
$$;

-- 8. Admin RPC: Transfer, Update Posting, Deactivate, or Replace Officer
CREATE OR REPLACE FUNCTION public.transfer_or_replace_officer(
  p_officer_id uuid,
  p_new_district text,
  p_new_division text,
  p_new_mandal text,
  p_new_designation text,
  p_new_cluster text DEFAULT '',
  p_new_status text DEFAULT 'active',
  p_replace_officer_id uuid DEFAULT NULL,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_officer public.officer_profiles%ROWTYPE;
  v_replaced public.officer_profiles%ROWTYPE;
BEGIN
  IF NOT (SELECT is_portal_admin()) THEN
    RAISE EXCEPTION 'Only portal administrators can transfer or replace officers.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_officer FROM public.officer_profiles WHERE id = p_officer_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Officer profile not found.');
  END IF;

  -- Optionally deactivate the officer being replaced (preserving their record & history)
  IF p_replace_officer_id IS NOT NULL AND p_replace_officer_id <> p_officer_id THEN
    SELECT * INTO v_replaced FROM public.officer_profiles WHERE id = p_replace_officer_id FOR UPDATE;
    IF FOUND THEN
      UPDATE public.officer_profiles
      SET status = 'inactive',
          updated_at = now()
      WHERE id = p_replace_officer_id;

      UPDATE public.officer_post_assignments
      SET assigned_officer_id = NULL,
          post_status = 'vacant',
          updated_at = now()
      WHERE assigned_officer_id = p_replace_officer_id;

      INSERT INTO public.officer_registration_history (
        officer_id, action,
        previous_district, previous_division, previous_mandal, previous_designation, previous_cluster, previous_status,
        new_district, new_division, new_mandal, new_designation, new_cluster, new_status,
        reason, performed_by
      ) VALUES (
        p_replace_officer_id, 'replaced',
        v_replaced.district, v_replaced.division, v_replaced.mandal, v_replaced.designation, v_replaced.assigned_cluster, v_replaced.status,
        v_replaced.district, v_replaced.division, v_replaced.mandal, v_replaced.designation, v_replaced.assigned_cluster, 'inactive',
        coalesce(p_reason, 'Replaced by ' || v_officer.full_name), (SELECT auth.uid())
      );
    END IF;
  END IF;

  -- Mark previous post vacant if moving or deactivating
  UPDATE public.officer_post_assignments
  SET assigned_officer_id = NULL,
      post_status = 'vacant',
      updated_at = now()
  WHERE assigned_officer_id = p_officer_id;

  UPDATE public.officer_profiles
  SET district = trim(p_new_district),
      division = trim(coalesce(p_new_division, '')),
      mandal = trim(p_new_mandal),
      designation = upper(trim(p_new_designation)),
      assigned_cluster = trim(coalesce(p_new_cluster, '')),
      status = p_new_status,
      approved_at = CASE WHEN p_new_status = 'active' AND approved_at IS NULL THEN now() ELSE approved_at END,
      approved_by = CASE WHEN p_new_status = 'active' AND approved_by IS NULL THEN (SELECT auth.uid()) ELSE approved_by END,
      updated_at = now()
  WHERE id = p_officer_id;

  IF p_new_status = 'active' THEN
    INSERT INTO public.officer_post_assignments (
      district, division, mandal, designation, assigned_cluster, assigned_officer_id, post_status
    ) VALUES (
      trim(p_new_district),
      trim(coalesce(p_new_division, '')),
      trim(p_new_mandal),
      upper(trim(p_new_designation)),
      trim(coalesce(p_new_cluster, '')),
      p_officer_id,
      'occupied'
    )
    ON CONFLICT (
      lower(regexp_replace(trim(district), '\s+', ' ', 'g')),
      lower(regexp_replace(trim(division), '\s+', ' ', 'g')),
      lower(regexp_replace(trim(mandal), '\s+', ' ', 'g')),
      upper(trim(designation)),
      lower(regexp_replace(trim(assigned_cluster), '\s+', ' ', 'g'))
    )
    DO UPDATE SET
      assigned_officer_id = p_officer_id,
      post_status = 'occupied',
      updated_at = now();
  END IF;

  INSERT INTO public.officer_registration_history (
    officer_id, action,
    previous_district, previous_division, previous_mandal, previous_designation, previous_cluster, previous_status,
    new_district, new_division, new_mandal, new_designation, new_cluster, new_status,
    reason, performed_by
  ) VALUES (
    p_officer_id,
    CASE WHEN p_new_status IN ('inactive', 'suspended') THEN 'deactivated' ELSE 'transfer' END,
    v_officer.district, v_officer.division, v_officer.mandal, v_officer.designation, v_officer.assigned_cluster, v_officer.status,
    trim(p_new_district), trim(coalesce(p_new_division, '')), trim(p_new_mandal), upper(trim(p_new_designation)), trim(coalesce(p_new_cluster, '')), p_new_status,
    p_reason, (SELECT auth.uid())
  );

  RETURN jsonb_build_object('success', true);
END;
$$;
