-- =====================================================================
-- Migration: 20261242000000_harden_otp_and_officer_profiles.sql
-- Description:
--   1. Drop public anon policy on officer_email_otps and revoke table access
--      from PUBLIC/anon/authenticated (service_role + SECURITY DEFINER RPCs only).
--   2. Restrict save_officer_email_otp RPC execution to service_role.
--   3. Keep registration OTP unconsumed until register-officer atomically
--      verifies & consumes it via consume_officer_email_otp (matching reset_password).
--   4. Lock designation, role, and status on officer_profiles self-updates.
-- =====================================================================

-- 1. Lock down officer_email_otps direct table access
DROP POLICY IF EXISTS "Allow anon insert and select on officer_email_otps" ON public.officer_email_otps;
REVOKE ALL ON TABLE public.officer_email_otps FROM PUBLIC, anon, authenticated;

-- 2. Restrict save_officer_email_otp to service_role (Edge Functions)
REVOKE ALL ON FUNCTION public.save_officer_email_otp(text, text, text, jsonb, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_officer_email_otp(text, text, text, jsonb, integer) TO service_role;

-- 3. Do not consume registration or reset_password OTPs during Step 2 check;
--    Step 3 Edge Functions (register-officer / reset-password) consume them atomically.
CREATE OR REPLACE FUNCTION public.verify_officer_email_otp(
  p_email TEXT,
  p_otp_code TEXT,
  p_purpose TEXT DEFAULT 'registration'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_record RECORD;
BEGIN
  SELECT * INTO v_record
  FROM public.officer_email_otps
  WHERE email = LOWER(TRIM(p_email))
    AND purpose = p_purpose
    AND consumed = FALSE
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'No active OTP found. Please request a new code.');
  END IF;

  IF v_record.expires_at < timezone('utc'::text, now()) THEN
    UPDATE public.officer_email_otps SET consumed = TRUE WHERE id = v_record.id;
    RETURN jsonb_build_object('success', FALSE, 'error', 'OTP code has expired. Please request a new one.');
  END IF;

  IF COALESCE(v_record.attempts, 0) >= 5 THEN
    UPDATE public.officer_email_otps SET consumed = TRUE WHERE id = v_record.id;
    RETURN jsonb_build_object('success', FALSE, 'error', 'Too many failed attempts. Please request a new OTP.');
  END IF;

  IF v_record.otp_code <> TRIM(p_otp_code) THEN
    UPDATE public.officer_email_otps SET attempts = COALESCE(attempts, 0) + 1 WHERE id = v_record.id;
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid OTP code. Please enter the correct 6-digit code.');
  END IF;

  -- Only login OTPs are single-step consumed here; registration and reset_password
  -- are atomically consumed by their respective Edge Functions in Step 3.
  IF v_record.purpose NOT IN ('reset_password', 'registration') THEN
    UPDATE public.officer_email_otps SET consumed = TRUE WHERE id = v_record.id;
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'message', 'OTP verified successfully.',
    'payload', v_record.payload
  );
END;
$$;

-- Atomic OTP verification + consumption for Edge Functions (service_role only)
CREATE OR REPLACE FUNCTION public.consume_officer_email_otp(
  p_email TEXT,
  p_otp_code TEXT,
  p_purpose TEXT DEFAULT 'registration'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_record RECORD;
BEGIN
  SELECT * INTO v_record
  FROM public.officer_email_otps
  WHERE email = LOWER(TRIM(p_email))
    AND purpose = p_purpose
    AND consumed = FALSE
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', FALSE, 'error', 'No active OTP found. Please request a new verification code.', 'status', 400);
  END IF;

  IF v_record.expires_at < timezone('utc'::text, now()) THEN
    UPDATE public.officer_email_otps SET consumed = TRUE WHERE id = v_record.id;
    RETURN jsonb_build_object('success', FALSE, 'error', 'Verification code has expired. Please request a new one.', 'status', 400);
  END IF;

  IF COALESCE(v_record.attempts, 0) >= 5 THEN
    UPDATE public.officer_email_otps SET consumed = TRUE WHERE id = v_record.id;
    RETURN jsonb_build_object('success', FALSE, 'error', 'Too many failed attempts. Please request a new verification code.', 'status', 429);
  END IF;

  IF v_record.otp_code <> TRIM(p_otp_code) THEN
    UPDATE public.officer_email_otps SET attempts = COALESCE(attempts, 0) + 1 WHERE id = v_record.id;
    RETURN jsonb_build_object('success', FALSE, 'error', 'Invalid verification code. Please enter the correct 6-digit code.', 'status', 400);
  END IF;

  UPDATE public.officer_email_otps SET consumed = TRUE WHERE id = v_record.id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'message', 'OTP verified and consumed.',
    'payload', v_record.payload
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_officer_email_otp(text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_officer_email_otp(text, text, text) TO service_role;

-- 4. Lock designation, role, and status in addition to jurisdiction fields
CREATE OR REPLACE FUNCTION public.protect_officer_jurisdiction_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.id = auth.uid()
     AND NOT public.is_portal_admin() THEN
    NEW.district := OLD.district;
    NEW.mandal := OLD.mandal;
    NEW.division := OLD.division;
    NEW.designation := OLD.designation;
    NEW.role := OLD.role;
    NEW.status := OLD.status;
  END IF;
  RETURN NEW;
END;
$$;
