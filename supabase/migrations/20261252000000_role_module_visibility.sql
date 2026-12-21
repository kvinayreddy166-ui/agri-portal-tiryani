-- Role-wise module visibility controls for User Management (Admin).
-- Each row stores the list of module IDs that are HIDDEN for a given officer designation role_key.

CREATE TABLE IF NOT EXISTS public.role_module_visibility (
  role_key text PRIMARY KEY CHECK (role_key IN ('AEO', 'MAO', 'ADA', 'DAO', 'DNO')),
  hidden_modules text[] NOT NULL DEFAULT '{}'::text[],
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.role_module_visibility ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated users can read role module visibility" ON public.role_module_visibility;
CREATE POLICY "Authenticated users can read role module visibility"
  ON public.role_module_visibility
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Portal admins can manage role module visibility" ON public.role_module_visibility;
CREATE POLICY "Portal admins can manage role module visibility"
  ON public.role_module_visibility
  FOR ALL
  TO authenticated
  USING ((SELECT is_portal_admin()))
  WITH CHECK ((SELECT is_portal_admin()));

-- Preserve existing default: QC Dashboard hidden from AEO and Knowledge Base hidden from all officer roles until admin enables it.
INSERT INTO public.role_module_visibility (role_key, hidden_modules)
VALUES
  ('AEO', ARRAY['supervisor-dashboard', 'knowledge']::text[]),
  ('MAO', ARRAY['knowledge']::text[]),
  ('ADA', ARRAY['knowledge']::text[]),
  ('DAO', ARRAY['knowledge']::text[]),
  ('DNO', ARRAY['knowledge']::text[])
ON CONFLICT (role_key) DO NOTHING;
