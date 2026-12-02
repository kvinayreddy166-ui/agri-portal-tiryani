-- =====================================================================
-- Migration: 20261243000000_postgres_advisors_remediation.sql
-- Description:
--   Remediate Supabase Security & Performance Advisor findings following
--   Postgres & RLS best practices:
--   1. Fix Security ERROR (0015): remove user_metadata reference from
--      public.dealers policy "Dealers can view own dealer record".
--   2. Fix Security WARN (0011): set immutable search_path on remaining
--      public helper/trigger functions.
--   3. Fix Performance INFO (0001): add covering indexes for unindexed
--      foreign keys on feedback tables.
--   4. Fix Performance WARN (0009): drop redundant duplicate indexes.
--   5. Fix Performance WARN (0003): rewrite 113 auth_rls_initplan RLS
--      policies to cache auth.* / helper calls via (SELECT ...) InitPlans
--      and replace deprecated auth.role() = 'authenticated' checks with
--      explicit TO authenticated clauses.
-- =====================================================================

-- 1. Pin search_path on functions flagged by lint 0011
ALTER FUNCTION public.handle_updated_at() SET search_path = public;
ALTER FUNCTION public.location_key(text) SET search_path = public;
ALTER FUNCTION public.feedback_assign_ticket_number() SET search_path = public;
ALTER FUNCTION public.notifications_guard_update() SET search_path = public;

-- 2. Wrap auth calls in (SELECT ...) inside security helper functions
CREATE OR REPLACE FUNCTION public.is_portal_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT auth.uid()) = '0aa47647-42c0-4000-af00-e10ef4c2a77b'::uuid
    OR lower(COALESCE((SELECT auth.jwt()) ->> 'email', '')) = 'k.vinayreddy166@gmail.com',
    FALSE
  );
$$;

CREATE OR REPLACE FUNCTION public.current_dealer_id()
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    (
      SELECT d.id
      FROM public.dealers d
      WHERE d.portal_email = lower(coalesce((SELECT auth.jwt()) ->> 'email', ''))
      LIMIT 1
    ),
    nullif((SELECT auth.jwt()) -> 'app_metadata' ->> 'dealer_id', '')::uuid
  );
$$;

CREATE OR REPLACE FUNCTION public.is_dealer_portal_user()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(
    EXISTS (
      SELECT 1
      FROM public.dealers d
      WHERE d.portal_email = lower(coalesce((SELECT auth.jwt()) ->> 'email', ''))
    ),
    false
  )
  OR coalesce((SELECT auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'dealer';
$$;

CREATE OR REPLACE FUNCTION public.is_dno_officer()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.officer_profiles op
    WHERE op.id = (SELECT auth.uid()) AND upper(op.designation) = 'DNO'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_officer_user()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    EXISTS (
      SELECT 1 FROM public.officer_profiles op WHERE op.id = (SELECT auth.uid())
    )
    OR ((SELECT auth.jwt()) -> 'app_metadata' ->> 'role') = 'officer',
    FALSE
  );
$$;

-- 3. Add covering indexes for unindexed foreign keys (lint 0001)
CREATE INDEX IF NOT EXISTS idx_feedback_assigned_to ON public.feedback (assigned_to);
CREATE INDEX IF NOT EXISTS idx_feedback_activity_actor_id ON public.feedback_activity (actor_id);
CREATE INDEX IF NOT EXISTS idx_feedback_responses_responder_id ON public.feedback_responses (responder_id);
CREATE INDEX IF NOT EXISTS idx_feedback_votes_user_id ON public.feedback_votes (user_id);

-- 4. Drop non-constraint redundant duplicate indexes (lint 0009)
DROP INDEX IF EXISTS public.idx_crop_intelligence_slug;
DROP INDEX IF EXISTS public.idx_dealer_stock_fertilizer;
DROP INDEX IF EXISTS public.idx_dealer_stock_dealer_fertilizer;
DROP INDEX IF EXISTS public.idx_fertilizer_calc_records_created_by;
DROP INDEX IF EXISTS public.idx_knowledge_docs_created_by;
DROP INDEX IF EXISTS public.idx_knowledge_docs_superseded_by;
DROP INDEX IF EXISTS public.idx_officer_doc_archive_parent_id;
DROP INDEX IF EXISTS public.idx_quality_targets_cat_year;
DROP INDEX IF EXISTS public.idx_subsidy_program_year;

-- 5. Rewrite all 113 RLS policies flagged for auth_rls_initplan / user_metadata

DROP POLICY IF EXISTS "Admin can delete excel_uploads" ON public.excel_uploads;
CREATE POLICY "Admin can delete excel_uploads"
  ON public.excel_uploads FOR DELETE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can insert fertilizer stock" ON public.fertilizer_stock;
CREATE POLICY "Admin can insert fertilizer stock"
  ON public.fertilizer_stock FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can update fertilizer stock" ON public.fertilizer_stock;
CREATE POLICY "Admin can update fertilizer stock"
  ON public.fertilizer_stock FOR UPDATE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can delete fertilizer stock" ON public.fertilizer_stock;
CREATE POLICY "Admin can delete fertilizer stock"
  ON public.fertilizer_stock FOR DELETE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can insert crop data" ON public.crop_data;
CREATE POLICY "Admin can insert crop data"
  ON public.crop_data FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can update crop data" ON public.crop_data;
CREATE POLICY "Admin can update crop data"
  ON public.crop_data FOR UPDATE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can delete crop data" ON public.crop_data;
CREATE POLICY "Admin can delete crop data"
  ON public.crop_data FOR DELETE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can insert schemes" ON public.schemes;
CREATE POLICY "Admin can insert schemes"
  ON public.schemes FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can update schemes" ON public.schemes;
CREATE POLICY "Admin can update schemes"
  ON public.schemes FOR UPDATE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can delete schemes" ON public.schemes;
CREATE POLICY "Admin can delete schemes"
  ON public.schemes FOR DELETE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin and officers can insert dealers" ON public.dealers;
CREATE POLICY "Admin and officers can insert dealers"
  ON public.dealers FOR INSERT
  TO authenticated
  WITH CHECK (((SELECT public.is_portal_admin()) OR ((SELECT public.is_officer_user()) AND (created_by = (SELECT auth.uid())))));

DROP POLICY IF EXISTS "Admin can insert excel_uploads" ON public.excel_uploads;
CREATE POLICY "Admin can insert excel_uploads"
  ON public.excel_uploads FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage settings" ON public.settings;
CREATE POLICY "Admin can manage settings"
  ON public.settings FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage site_content" ON public.site_content;
CREATE POLICY "Admin can manage site_content"
  ON public.site_content FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Users manage own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users manage own push subscriptions"
  ON public.push_subscriptions FOR ALL
  TO authenticated
  USING ((user_id = (SELECT auth.uid())))
  WITH CHECK ((user_id = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Admin can insert quality control targets" ON public.quality_control_targets;
CREATE POLICY "Admin can insert quality control targets"
  ON public.quality_control_targets FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can update quality control targets" ON public.quality_control_targets;
CREATE POLICY "Admin can update quality control targets"
  ON public.quality_control_targets FOR UPDATE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can delete quality control targets" ON public.quality_control_targets;
CREATE POLICY "Admin can delete quality control targets"
  ON public.quality_control_targets FOR DELETE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can insert quality control samples" ON public.quality_control_samples;
CREATE POLICY "Admin can insert quality control samples"
  ON public.quality_control_samples FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can update quality control samples" ON public.quality_control_samples;
CREATE POLICY "Admin can update quality control samples"
  ON public.quality_control_samples FOR UPDATE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can delete quality control samples" ON public.quality_control_samples;
CREATE POLICY "Admin can delete quality control samples"
  ON public.quality_control_samples FOR DELETE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can insert farm mechanization documents" ON public.farm_mechanization_documents;
CREATE POLICY "Admin can insert farm mechanization documents"
  ON public.farm_mechanization_documents FOR INSERT
  TO authenticated
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can delete farm mechanization documents" ON public.farm_mechanization_documents;
CREATE POLICY "Admin can delete farm mechanization documents"
  ON public.farm_mechanization_documents FOR DELETE
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "sample_targets_select" ON public.sample_targets;
CREATE POLICY "sample_targets_select"
  ON public.sample_targets FOR SELECT
  TO authenticated
  USING (((created_by = (SELECT auth.uid())) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "sample_targets_insert" ON public.sample_targets;
CREATE POLICY "sample_targets_insert"
  ON public.sample_targets FOR INSERT
  TO authenticated
  WITH CHECK (((created_by = (SELECT auth.uid())) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "sample_targets_update" ON public.sample_targets;
CREATE POLICY "sample_targets_update"
  ON public.sample_targets FOR UPDATE
  TO authenticated
  USING (((created_by = (SELECT auth.uid())) OR (SELECT public.is_portal_admin())))
  WITH CHECK (((created_by = (SELECT auth.uid())) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Admin can insert gos_circulars" ON public.gos_circulars;
CREATE POLICY "Admin can insert gos_circulars"
  ON public.gos_circulars FOR INSERT
  TO authenticated
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can update gos_circulars" ON public.gos_circulars;
CREATE POLICY "Admin can update gos_circulars"
  ON public.gos_circulars FOR UPDATE
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "sample_targets_delete" ON public.sample_targets;
CREATE POLICY "sample_targets_delete"
  ON public.sample_targets FOR DELETE
  TO authenticated
  USING (((created_by = (SELECT auth.uid())) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Admin can delete gos_circulars" ON public.gos_circulars;
CREATE POLICY "Admin can delete gos_circulars"
  ON public.gos_circulars FOR DELETE
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage subsidy records" ON public.subsidy_cell_records;
CREATE POLICY "Admin can manage subsidy records"
  ON public.subsidy_cell_records FOR ALL
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can view farmer grievances" ON public.farmer_grievances;
CREATE POLICY "Admin can view farmer grievances"
  ON public.farmer_grievances FOR SELECT
  TO authenticated
  USING (((SELECT auth.email()) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can view excel_uploads" ON public.excel_uploads;
CREATE POLICY "Admin can view excel_uploads"
  ON public.excel_uploads FOR SELECT
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can insert scheme beneficiaries" ON public.scheme_beneficiaries;
CREATE POLICY "Admin can insert scheme beneficiaries"
  ON public.scheme_beneficiaries FOR INSERT
  TO authenticated
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can update scheme beneficiaries" ON public.scheme_beneficiaries;
CREATE POLICY "Admin can update scheme beneficiaries"
  ON public.scheme_beneficiaries FOR UPDATE
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can delete scheme beneficiaries" ON public.scheme_beneficiaries;
CREATE POLICY "Admin can delete scheme beneficiaries"
  ON public.scheme_beneficiaries FOR DELETE
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Officers can delete their own profile or admins can delete all" ON public.officer_profiles;
CREATE POLICY "Officers can delete their own profile or admins can delete all"
  ON public.officer_profiles FOR DELETE
  TO authenticated
  USING ((((SELECT auth.uid()) = id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Admin can insert forms_downloads" ON public.forms_downloads;
CREATE POLICY "Admin can insert forms_downloads"
  ON public.forms_downloads FOR INSERT
  TO authenticated
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can update forms_downloads" ON public.forms_downloads;
CREATE POLICY "Admin can update forms_downloads"
  ON public.forms_downloads FOR UPDATE
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can delete forms_downloads" ON public.forms_downloads;
CREATE POLICY "Admin can delete forms_downloads"
  ON public.forms_downloads FOR DELETE
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_varieties" ON public.crop_varieties;
CREATE POLICY "Admin can manage crop_varieties"
  ON public.crop_varieties FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_production" ON public.crop_production;
CREATE POLICY "Admin can manage crop_production"
  ON public.crop_production FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_fertilizers" ON public.crop_fertilizers;
CREATE POLICY "Admin can manage crop_fertilizers"
  ON public.crop_fertilizers FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_irrigation" ON public.crop_irrigation;
CREATE POLICY "Admin can manage crop_irrigation"
  ON public.crop_irrigation FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_weeds" ON public.crop_weeds;
CREATE POLICY "Admin can manage crop_weeds"
  ON public.crop_weeds FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_pests" ON public.crop_pests;
CREATE POLICY "Admin can manage crop_pests"
  ON public.crop_pests FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_diseases" ON public.crop_diseases;
CREATE POLICY "Admin can manage crop_diseases"
  ON public.crop_diseases FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_deficiencies" ON public.crop_deficiencies;
CREATE POLICY "Admin can manage crop_deficiencies"
  ON public.crop_deficiencies FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_advisories" ON public.crop_advisories;
CREATE POLICY "Admin can manage crop_advisories"
  ON public.crop_advisories FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_faqs" ON public.crop_faqs;
CREATE POLICY "Admin can manage crop_faqs"
  ON public.crop_faqs FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_images" ON public.crop_images;
CREATE POLICY "Admin can manage crop_images"
  ON public.crop_images FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_intelligence" ON public.crop_intelligence;
CREATE POLICY "Admin can manage crop_intelligence"
  ON public.crop_intelligence FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Dealers can view own dealer record" ON public.dealers;
CREATE POLICY "Dealers can view own dealer record"
  ON public.dealers FOR SELECT
  TO authenticated
  USING (
    (SELECT public.is_dealer_portal_user())
    AND (
      portal_email = lower(COALESCE((SELECT auth.jwt()) ->> 'email', ''))
      OR id = (SELECT public.current_dealer_id())
    )
  );

DROP POLICY IF EXISTS "Admin can manage fertilizer_grades" ON public.fertilizer_grades;
CREATE POLICY "Admin can manage fertilizer_grades"
  ON public.fertilizer_grades FOR ALL
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage crop_fertilizer_recommendations" ON public.crop_fertilizer_recommendations;
CREATE POLICY "Admin can manage crop_fertilizer_recommendations"
  ON public.crop_fertilizer_recommendations FOR ALL
  TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "officer_target_allocations_select" ON public.officer_target_allocations;
CREATE POLICY "officer_target_allocations_select"
  ON public.officer_target_allocations FOR SELECT
  TO authenticated
  USING (((allocated_by = (SELECT auth.uid())) OR (officer_id = (SELECT auth.uid())) OR (SELECT public.is_portal_admin()) OR ((officer_id IS NULL) AND (EXISTS ( SELECT 1
   FROM officer_profiles op
  WHERE ((op.id = (SELECT auth.uid())) AND (op.mandal = officer_target_allocations.mandal)))))));

DROP POLICY IF EXISTS "officer_target_allocations_insert" ON public.officer_target_allocations;
CREATE POLICY "officer_target_allocations_insert"
  ON public.officer_target_allocations FOR INSERT
  TO authenticated
  WITH CHECK (((allocated_by = (SELECT auth.uid())) AND ((SELECT public.is_portal_admin()) OR (SELECT public.is_dno_officer()))));

DROP POLICY IF EXISTS "Admin can delete crops" ON public.crops;
CREATE POLICY "Admin can delete crops"
  ON public.crops FOR DELETE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Authenticated can insert knowledge queries" ON public.knowledge_queries;
CREATE POLICY "Authenticated can insert knowledge queries"
  ON public.knowledge_queries FOR INSERT
  TO authenticated
  WITH CHECK (user_id IS NULL OR user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Users can read their own knowledge queries" ON public.knowledge_queries;
CREATE POLICY "Users can read their own knowledge queries"
  ON public.knowledge_queries FOR SELECT
  TO authenticated
  USING (((SELECT auth.uid()) = user_id));

DROP POLICY IF EXISTS "officer_target_allocations_update" ON public.officer_target_allocations;
CREATE POLICY "officer_target_allocations_update"
  ON public.officer_target_allocations FOR UPDATE
  TO authenticated
  USING (((allocated_by = (SELECT auth.uid())) AND ((SELECT public.is_portal_admin()) OR (SELECT public.is_dno_officer()))))
  WITH CHECK (((allocated_by = (SELECT auth.uid())) AND ((SELECT public.is_portal_admin()) OR (SELECT public.is_dno_officer()))));

DROP POLICY IF EXISTS "fertilizer calculation records admin read" ON public.fertilizer_calculation_records;
CREATE POLICY "fertilizer calculation records admin read"
  ON public.fertilizer_calculation_records FOR SELECT
  TO authenticated
  USING ((lower(COALESCE((SELECT auth.email()), ((SELECT auth.jwt()) ->> 'email'::text), ''::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "fertilizer calculation records admin write" ON public.fertilizer_calculation_records;
CREATE POLICY "fertilizer calculation records admin write"
  ON public.fertilizer_calculation_records FOR ALL
  TO authenticated
  USING ((lower(COALESCE((SELECT auth.email()), ((SELECT auth.jwt()) ->> 'email'::text), ''::text)) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((lower(COALESCE((SELECT auth.email()), ((SELECT auth.jwt()) ->> 'email'::text), ''::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can insert crops" ON public.crops;
CREATE POLICY "Admin can insert crops"
  ON public.crops FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can update crops" ON public.crops;
CREATE POLICY "Admin can update crops"
  ON public.crops FOR UPDATE
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "officer_target_allocations_delete" ON public.officer_target_allocations;
CREATE POLICY "officer_target_allocations_delete"
  ON public.officer_target_allocations FOR DELETE
  TO authenticated
  USING (((allocated_by = (SELECT auth.uid())) AND ((SELECT public.is_portal_admin()) OR (SELECT public.is_dno_officer()))));

DROP POLICY IF EXISTS "Owners can delete own feedback" ON public.feedback;
CREATE POLICY "Owners can delete own feedback"
  ON public.feedback FOR DELETE
  TO authenticated
  USING ((((SELECT auth.uid()) = user_id)));

DROP POLICY IF EXISTS "Authenticated users can submit feedback" ON public.feedback;
CREATE POLICY "Authenticated users can submit feedback"
  ON public.feedback FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.uid()) = user_id)));

DROP POLICY IF EXISTS "Users can read own feedback" ON public.feedback;
CREATE POLICY "Users can read own feedback"
  ON public.feedback FOR SELECT
  TO authenticated
  USING ((((SELECT auth.uid()) = user_id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Owners and admins can read responses" ON public.feedback_responses;
CREATE POLICY "Owners and admins can read responses"
  ON public.feedback_responses FOR SELECT
  TO authenticated
  USING (((SELECT public.is_portal_admin()) OR (EXISTS ( SELECT 1
   FROM feedback f
  WHERE ((f.id = feedback_responses.feedback_id) AND (f.user_id = (SELECT auth.uid())))))));

DROP POLICY IF EXISTS "Admins can insert responses" ON public.feedback_responses;
CREATE POLICY "Admins can insert responses"
  ON public.feedback_responses FOR INSERT
  TO authenticated
  WITH CHECK (((SELECT public.is_portal_admin()) AND (responder_id = (SELECT auth.uid()))));

DROP POLICY IF EXISTS "Users can delete own notifications" ON public.notifications;
CREATE POLICY "Users can delete own notifications"
  ON public.notifications FOR DELETE
  TO authenticated
  USING (((SELECT auth.uid()) = user_id));

DROP POLICY IF EXISTS "Owners and admins can read activity" ON public.feedback_activity;
CREATE POLICY "Owners and admins can read activity"
  ON public.feedback_activity FOR SELECT
  TO authenticated
  USING (((SELECT public.is_portal_admin()) OR (EXISTS ( SELECT 1
   FROM feedback f
  WHERE ((f.id = feedback_activity.feedback_id) AND (f.user_id = (SELECT auth.uid())))))));

DROP POLICY IF EXISTS "Authenticated can read votes" ON public.feedback_votes;
CREATE POLICY "Authenticated can read votes"
  ON public.feedback_votes FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Users can remove own vote" ON public.feedback_votes;
CREATE POLICY "Users can remove own vote"
  ON public.feedback_votes FOR DELETE
  TO authenticated
  USING (((SELECT auth.uid()) = user_id));

DROP POLICY IF EXISTS "officer_contacts_insert_policy" ON public.officer_contacts;
CREATE POLICY "officer_contacts_insert_policy"
  ON public.officer_contacts FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.email()) = 'k.vinayreddy166@gmail.com'::text)));

DROP POLICY IF EXISTS "officer_contacts_update_policy" ON public.officer_contacts;
CREATE POLICY "officer_contacts_update_policy"
  ON public.officer_contacts FOR UPDATE
  TO authenticated
  USING ((((SELECT auth.email()) = 'k.vinayreddy166@gmail.com'::text)))
  WITH CHECK ((((SELECT auth.email()) = 'k.vinayreddy166@gmail.com'::text)));

DROP POLICY IF EXISTS "officer_contacts_delete_policy" ON public.officer_contacts;
CREATE POLICY "officer_contacts_delete_policy"
  ON public.officer_contacts FOR DELETE
  TO authenticated
  USING ((((SELECT auth.email()) = 'k.vinayreddy166@gmail.com'::text)));

DROP POLICY IF EXISTS "Authenticated can read feature requests" ON public.feedback;
CREATE POLICY "Authenticated can read feature requests"
  ON public.feedback FOR SELECT
  TO authenticated
  USING (((category = 'feature_request'::text)));

DROP POLICY IF EXISTS "Users can read own notifications" ON public.notifications;
CREATE POLICY "Users can read own notifications"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (((SELECT auth.uid()) = user_id));

DROP POLICY IF EXISTS "Users can update own notifications" ON public.notifications;
CREATE POLICY "Users can update own notifications"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (((SELECT auth.uid()) = user_id))
  WITH CHECK (((SELECT auth.uid()) = user_id));

DROP POLICY IF EXISTS "Users can view their own tour diaries" ON public.tour_diaries;
CREATE POLICY "Users can view their own tour diaries"
  ON public.tour_diaries FOR SELECT
  TO authenticated
  USING (((SELECT auth.uid()) = officer_id));

DROP POLICY IF EXISTS "Users can insert their own tour diaries" ON public.tour_diaries;
CREATE POLICY "Users can insert their own tour diaries"
  ON public.tour_diaries FOR INSERT
  TO authenticated
  WITH CHECK (((SELECT auth.uid()) = officer_id));

DROP POLICY IF EXISTS "Users can update their own tour diaries" ON public.tour_diaries;
CREATE POLICY "Users can update their own tour diaries"
  ON public.tour_diaries FOR UPDATE
  TO authenticated
  USING (((SELECT auth.uid()) = officer_id))
  WITH CHECK (((SELECT auth.uid()) = officer_id));

DROP POLICY IF EXISTS "Users can delete their own tour diaries" ON public.tour_diaries;
CREATE POLICY "Users can delete their own tour diaries"
  ON public.tour_diaries FOR DELETE
  TO authenticated
  USING (((SELECT auth.uid()) = officer_id));

DROP POLICY IF EXISTS "Users can view their own tour journeys" ON public.tour_journeys;
CREATE POLICY "Users can view their own tour journeys"
  ON public.tour_journeys FOR SELECT
  TO authenticated
  USING (((SELECT auth.uid()) = officer_id));

DROP POLICY IF EXISTS "Users can insert their own tour journeys" ON public.tour_journeys;
CREATE POLICY "Users can insert their own tour journeys"
  ON public.tour_journeys FOR INSERT
  TO authenticated
  WITH CHECK (((SELECT auth.uid()) = officer_id));

DROP POLICY IF EXISTS "Users can update their own tour journeys" ON public.tour_journeys;
CREATE POLICY "Users can update their own tour journeys"
  ON public.tour_journeys FOR UPDATE
  TO authenticated
  USING (((SELECT auth.uid()) = officer_id))
  WITH CHECK (((SELECT auth.uid()) = officer_id));

DROP POLICY IF EXISTS "Users can delete their own tour journeys" ON public.tour_journeys;
CREATE POLICY "Users can delete their own tour journeys"
  ON public.tour_journeys FOR DELETE
  TO authenticated
  USING (((SELECT auth.uid()) = officer_id));

DROP POLICY IF EXISTS "Tombstones selectable by owner or admin" ON public.officer_record_tombstones;
CREATE POLICY "Tombstones selectable by owner or admin"
  ON public.officer_record_tombstones FOR SELECT
  TO authenticated
  USING (((officer_id = (SELECT auth.uid())) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Tombstones insertable by owner or admin" ON public.officer_record_tombstones;
CREATE POLICY "Tombstones insertable by owner or admin"
  ON public.officer_record_tombstones FOR INSERT
  TO authenticated
  WITH CHECK (((officer_id = (SELECT auth.uid())) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Authenticated can read active knowledge documents" ON public.knowledge_documents;
CREATE POLICY "Authenticated can read active knowledge documents"
  ON public.knowledge_documents FOR SELECT
  TO authenticated
  USING (((is_active = true) AND (deleted_at IS NULL)));

DROP POLICY IF EXISTS "Authenticated can read document categories" ON public.knowledge_document_categories;
CREATE POLICY "Authenticated can read document categories"
  ON public.knowledge_document_categories FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated can read knowledge chunks" ON public.knowledge_chunks;
CREATE POLICY "Authenticated can read knowledge chunks"
  ON public.knowledge_chunks FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Authenticated can insert knowledge feedback" ON public.knowledge_feedback;
CREATE POLICY "Authenticated can insert knowledge feedback"
  ON public.knowledge_feedback FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.knowledge_queries kq
      WHERE kq.id = query_id
        AND (kq.user_id IS NULL OR kq.user_id = (SELECT auth.uid()) OR (SELECT public.is_portal_admin()))
    )
  );

DROP POLICY IF EXISTS "Authenticated can read suggested questions" ON public.knowledge_suggested_questions;
CREATE POLICY "Authenticated can read suggested questions"
  ON public.knowledge_suggested_questions FOR SELECT
  TO authenticated
  USING (((is_active = true)));

DROP POLICY IF EXISTS "Admin manage cibrc recommendations" ON public.cibrc_recommendations;
CREATE POLICY "Admin manage cibrc recommendations"
  ON public.cibrc_recommendations FOR ALL
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Officers can read their own profile or admins can read all" ON public.officer_profiles;
CREATE POLICY "Officers can read their own profile or admins can read all"
  ON public.officer_profiles FOR SELECT
  TO authenticated
  USING ((((SELECT auth.uid()) = id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Officers can insert their own profile" ON public.officer_profiles;
CREATE POLICY "Officers can insert their own profile"
  ON public.officer_profiles FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.uid()) = id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Officers can update their own profile" ON public.officer_profiles;
CREATE POLICY "Officers can update their own profile"
  ON public.officer_profiles FOR UPDATE
  TO authenticated
  USING ((((SELECT auth.uid()) = id) OR (SELECT public.is_portal_admin())))
  WITH CHECK ((((SELECT auth.uid()) = id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Officers can manage their own inspections" ON public.officer_inspections;
CREATE POLICY "Officers can manage their own inspections"
  ON public.officer_inspections FOR ALL
  TO authenticated
  USING ((((SELECT auth.uid()) = officer_id) OR (SELECT public.is_portal_admin())))
  WITH CHECK ((((SELECT auth.uid()) = officer_id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Officers can manage their own statutory orders" ON public.officer_statutory_orders;
CREATE POLICY "Officers can manage their own statutory orders"
  ON public.officer_statutory_orders FOR ALL
  TO authenticated
  USING ((((SELECT auth.uid()) = officer_id) OR (SELECT public.is_portal_admin())))
  WITH CHECK ((((SELECT auth.uid()) = officer_id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Officers can manage their own sampling memos" ON public.officer_samples;
CREATE POLICY "Officers can manage their own sampling memos"
  ON public.officer_samples FOR ALL
  TO authenticated
  USING ((((SELECT auth.uid()) = officer_id) OR (SELECT public.is_portal_admin())))
  WITH CHECK ((((SELECT auth.uid()) = officer_id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Officers can manage their own cases" ON public.officer_cases;
CREATE POLICY "Officers can manage their own cases"
  ON public.officer_cases FOR ALL
  TO authenticated
  USING ((((SELECT auth.uid()) = officer_id) OR (SELECT public.is_portal_admin())))
  WITH CHECK ((((SELECT auth.uid()) = officer_id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Admin can view site hits" ON public.site_hits;
CREATE POLICY "Admin can view site hits"
  ON public.site_hits FOR SELECT
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Dealer can insert own fertilizer tracking" ON public.dealer_stock_allocation;
CREATE POLICY "Dealer can insert own fertilizer tracking"
  ON public.dealer_stock_allocation FOR INSERT
  TO authenticated
  WITH CHECK (((dealer_id IN ( SELECT d.id
   FROM dealers d
  WHERE (d.portal_email = ((SELECT auth.jwt()) ->> 'email'::text)))) OR (dealer_id = (SELECT public.current_dealer_id()))));

DROP POLICY IF EXISTS "Dealer can update own fertilizer tracking" ON public.dealer_stock_allocation;
CREATE POLICY "Dealer can update own fertilizer tracking"
  ON public.dealer_stock_allocation FOR UPDATE
  TO authenticated
  USING (((dealer_id IN ( SELECT d.id
   FROM dealers d
  WHERE (d.portal_email = ((SELECT auth.jwt()) ->> 'email'::text)))) OR (dealer_id = (SELECT public.current_dealer_id()))))
  WITH CHECK (((dealer_id IN ( SELECT d.id
   FROM dealers d
  WHERE (d.portal_email = ((SELECT auth.jwt()) ->> 'email'::text)))) OR (dealer_id = (SELECT public.current_dealer_id()))));

DROP POLICY IF EXISTS "Users can vote on feedback" ON public.feedback_votes;
CREATE POLICY "Users can vote on feedback"
  ON public.feedback_votes FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.uid()) = user_id) AND (EXISTS ( SELECT 1
   FROM feedback f
  WHERE ((f.id = feedback_votes.feedback_id) AND (f.category = 'feature_request'::text))))));

DROP POLICY IF EXISTS "Officers can read their own archived documents" ON public.officer_document_archive;
CREATE POLICY "Officers can read their own archived documents"
  ON public.officer_document_archive FOR SELECT
  TO authenticated
  USING ((((SELECT auth.uid()) = user_id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Officers can insert their own archived documents" ON public.officer_document_archive;
CREATE POLICY "Officers can insert their own archived documents"
  ON public.officer_document_archive FOR INSERT
  TO authenticated
  WITH CHECK ((((SELECT auth.uid()) = user_id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Officers can update their own archived documents" ON public.officer_document_archive;
CREATE POLICY "Officers can update their own archived documents"
  ON public.officer_document_archive FOR UPDATE
  TO authenticated
  USING ((((SELECT auth.uid()) = user_id) OR (SELECT public.is_portal_admin())))
  WITH CHECK ((((SELECT auth.uid()) = user_id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Officers can delete their own archived documents" ON public.officer_document_archive;
CREATE POLICY "Officers can delete their own archived documents"
  ON public.officer_document_archive FOR DELETE
  TO authenticated
  USING ((((SELECT auth.uid()) = user_id) OR (SELECT public.is_portal_admin())));

DROP POLICY IF EXISTS "Admin can view client errors" ON public.client_errors;
CREATE POLICY "Admin can view client errors"
  ON public.client_errors FOR SELECT
  TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));
