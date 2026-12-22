-- =====================================================================
-- Migration: 20261250000000_remove_elevated_officer_role.sql
-- Description:
--   Removes the elevated officer privilege for agofficetiryani@gmail.com
--   so it is treated as a standard officer account subject to normal
--   designation and jurisdiction RLS rules.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.is_elevated_officer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT FALSE;
$$;
