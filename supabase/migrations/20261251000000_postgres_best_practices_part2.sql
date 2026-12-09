-- Postgres Best Practices Remediation (Part 2)
-- Non-destructive: preserves all data, tables, and application functionality.
-- 1. Add missing covering index for officer_post_assignments.assigned_officer_id FK.
-- 2. Drop redundant duplicate index idx_officer_samples_officer (covered by unique index officer_samples_officer_commodity_code_key).
-- 3. Tighten EXECUTE grants on internal/trigger/admin-only SECURITY DEFINER functions.
-- 4. Consolidate multiple permissive RLS policies into single per-action policies.

-- ============================================================================
-- 1. Indexes
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_officer_post_assignments_officer_id
  ON public.officer_post_assignments (assigned_officer_id);

DROP INDEX IF EXISTS public.idx_officer_samples_officer;

-- ============================================================================
-- 2. SECURITY DEFINER Function Execute Privileges
-- ============================================================================
-- Internal notification helper (called only by triggers/definer functions)
REVOKE ALL ON FUNCTION public.notify_user(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;

-- Trigger functions (do not need direct RPC execution by anon/authenticated)
REVOKE ALL ON FUNCTION public.feedback_log_response_activity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.feedback_log_ticket_activity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.feedback_notify_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.feedback_notify_response() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.feedback_notify_status_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.feedback_sync_vote_count() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.security_audit_row_trigger() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.trg_officer_profiles_jurisdiction_guard() FROM PUBLIC, anon, authenticated;

-- Authenticated/admin-only RPCs (revoke anon, keep authenticated)
REVOKE EXECUTE ON FUNCTION public.delete_officer_account(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_officer_account(uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.review_officer_registration(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_officer_registration(uuid, text, text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.transfer_or_replace_officer(uuid, text, text, text, text, text, text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_or_replace_officer(uuid, text, text, text, text, text, text, uuid, text) TO authenticated;

-- ============================================================================
-- 3. Consolidate Multiple Permissive RLS Policies
-- ============================================================================

-- 3a. cibrc_recommendations (keep public SELECT, split admin ALL -> INSERT/UPDATE/DELETE)
DROP POLICY IF EXISTS "Admin manage cibrc recommendations" ON public.cibrc_recommendations;
CREATE POLICY "Admin insert cibrc recommendations"
  ON public.cibrc_recommendations FOR INSERT TO authenticated
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin update cibrc recommendations"
  ON public.cibrc_recommendations FOR UPDATE TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin delete cibrc recommendations"
  ON public.cibrc_recommendations FOR DELETE TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

-- 3b. crop_* tables (keep authenticated SELECT, split admin ALL -> INSERT/UPDATE/DELETE)
DO $$
DECLARE
  t text;
  crop_tables text[] := ARRAY[
    'crop_advisories',
    'crop_deficiencies',
    'crop_diseases',
    'crop_faqs',
    'crop_fertilizers',
    'crop_images',
    'crop_intelligence',
    'crop_irrigation',
    'crop_pests',
    'crop_production',
    'crop_varieties',
    'crop_weeds'
  ];
BEGIN
  FOREACH t IN ARRAY crop_tables LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'Admin can manage ' || t, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK ((((SELECT auth.jwt()) ->> ''email''::text) = ''k.vinayreddy166@gmail.com''::text))',
      'Admin can insert ' || t, t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING ((((SELECT auth.jwt()) ->> ''email''::text) = ''k.vinayreddy166@gmail.com''::text)) WITH CHECK ((((SELECT auth.jwt()) ->> ''email''::text) = ''k.vinayreddy166@gmail.com''::text))',
      'Admin can update ' || t, t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING ((((SELECT auth.jwt()) ->> ''email''::text) = ''k.vinayreddy166@gmail.com''::text))',
      'Admin can delete ' || t, t
    );
  END LOOP;
END $$;

-- 3c. crop_fertilizer_recommendations & fertilizer_grades (disjoint anon/auth SELECTs; split admin ALL)
DROP POLICY IF EXISTS "Admin can manage crop_fertilizer_recommendations" ON public.crop_fertilizer_recommendations;
CREATE POLICY "Admin can insert crop_fertilizer_recommendations"
  ON public.crop_fertilizer_recommendations FOR INSERT TO authenticated
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin can update crop_fertilizer_recommendations"
  ON public.crop_fertilizer_recommendations FOR UPDATE TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin can delete crop_fertilizer_recommendations"
  ON public.crop_fertilizer_recommendations FOR DELETE TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage fertilizer_grades" ON public.fertilizer_grades;
CREATE POLICY "Admin can insert fertilizer_grades"
  ON public.fertilizer_grades FOR INSERT TO authenticated
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin can update fertilizer_grades"
  ON public.fertilizer_grades FOR UPDATE TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin can delete fertilizer_grades"
  ON public.fertilizer_grades FOR DELETE TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

-- 3d. settings & site_content & subsidy_cell_records
DROP POLICY IF EXISTS "Admin can manage settings" ON public.settings;
CREATE POLICY "Admin can insert settings"
  ON public.settings FOR INSERT TO authenticated
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin can update settings"
  ON public.settings FOR UPDATE TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin can delete settings"
  ON public.settings FOR DELETE TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage site_content" ON public.site_content;
CREATE POLICY "Admin can insert site_content"
  ON public.site_content FOR INSERT TO authenticated
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin can update site_content"
  ON public.site_content FOR UPDATE TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin can delete site_content"
  ON public.site_content FOR DELETE TO authenticated
  USING ((((SELECT auth.jwt()) ->> 'email'::text) = 'k.vinayreddy166@gmail.com'::text));

DROP POLICY IF EXISTS "Admin can manage subsidy records" ON public.subsidy_cell_records;
CREATE POLICY "Admin can insert subsidy records"
  ON public.subsidy_cell_records FOR INSERT TO authenticated
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin can update subsidy records"
  ON public.subsidy_cell_records FOR UPDATE TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text))
  WITH CHECK ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));
CREATE POLICY "Admin can delete subsidy records"
  ON public.subsidy_cell_records FOR DELETE TO authenticated
  USING ((lower(((SELECT auth.jwt()) ->> 'email'::text)) = 'k.vinayreddy166@gmail.com'::text));

-- 3e. farmer_database
DROP POLICY IF EXISTS "Admin can manage farmer database" ON public.farmer_database;
CREATE POLICY "Admin can insert farmer database"
  ON public.farmer_database FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_portal_admin()));
CREATE POLICY "Admin can update farmer database"
  ON public.farmer_database FOR UPDATE TO authenticated
  USING ((SELECT public.is_portal_admin()))
  WITH CHECK ((SELECT public.is_portal_admin()));
CREATE POLICY "Admin can delete farmer database"
  ON public.farmer_database FOR DELETE TO authenticated
  USING ((SELECT public.is_portal_admin()));

-- 3f. fertilizer_calculation_records (drop redundant admin read covered by admin write FOR ALL)
DROP POLICY IF EXISTS "fertilizer calculation records admin read" ON public.fertilizer_calculation_records;

-- 3g. forms_downloads (scope public policy to anon only; authenticated uses Anyone can view)
DROP POLICY IF EXISTS "Public can view forms_downloads" ON public.forms_downloads;
CREATE POLICY "Public can view forms_downloads"
  ON public.forms_downloads FOR SELECT TO anon
  USING (category = ANY (ARRAY['fertilizers'::text, 'seed'::text, 'pesticides'::text]));

-- 3h. officer_contacts (drop exact duplicate SELECT policy)
DROP POLICY IF EXISTS "officer_contacts_select_policy" ON public.officer_contacts;

-- 3i. officer_post_assignments (keep public SELECT, split admin ALL -> INSERT/UPDATE/DELETE)
DROP POLICY IF EXISTS "Admins can manage post assignments" ON public.officer_post_assignments;
CREATE POLICY "Admins can insert post assignments"
  ON public.officer_post_assignments FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.is_portal_admin()));
CREATE POLICY "Admins can update post assignments"
  ON public.officer_post_assignments FOR UPDATE TO authenticated
  USING ((SELECT public.is_portal_admin()))
  WITH CHECK ((SELECT public.is_portal_admin()));
CREATE POLICY "Admins can delete post assignments"
  ON public.officer_post_assignments FOR DELETE TO authenticated
  USING ((SELECT public.is_portal_admin()));

-- 3j. knowledge_queries (consolidate SELECT)
DROP POLICY IF EXISTS "Admins can read knowledge queries" ON public.knowledge_queries;
DROP POLICY IF EXISTS "Users can read their own knowledge queries" ON public.knowledge_queries;
CREATE POLICY "Authenticated can read permitted knowledge queries"
  ON public.knowledge_queries FOR SELECT TO authenticated
  USING ((SELECT public.is_knowledge_admin()) OR ((SELECT auth.uid()) = user_id));

-- 3k. push_subscriptions (split user ALL into INSERT/UPDATE/DELETE + consolidated SELECT)
DROP POLICY IF EXISTS "Users manage own push subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Portal admin can read push subscriptions" ON public.push_subscriptions;
CREATE POLICY "Users and admins can read push subscriptions"
  ON public.push_subscriptions FOR SELECT TO authenticated
  USING ((user_id = (SELECT auth.uid())) OR (SELECT public.is_portal_admin()));
CREATE POLICY "Users can insert own push subscriptions"
  ON public.push_subscriptions FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Users can update own push subscriptions"
  ON public.push_subscriptions FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY "Users can delete own push subscriptions"
  ON public.push_subscriptions FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 3l. feedback (consolidate SELECT & DELETE, scope UPDATE to authenticated)
DROP POLICY IF EXISTS "Authenticated can read feature requests" ON public.feedback;
DROP POLICY IF EXISTS "Users can read own feedback" ON public.feedback;
CREATE POLICY "Authenticated can read permitted feedback"
  ON public.feedback FOR SELECT TO authenticated
  USING (((SELECT auth.uid()) = user_id) OR (SELECT public.is_portal_admin()) OR (category = 'feature_request'::text));

DROP POLICY IF EXISTS "Admins can delete feedback" ON public.feedback;
DROP POLICY IF EXISTS "Owners can delete own feedback" ON public.feedback;
CREATE POLICY "Authenticated can delete permitted feedback"
  ON public.feedback FOR DELETE TO authenticated
  USING (((SELECT auth.uid()) = user_id) OR (SELECT public.is_portal_admin()));

DROP POLICY IF EXISTS "Admins can update feedback" ON public.feedback;
CREATE POLICY "Admins can update feedback"
  ON public.feedback FOR UPDATE TO authenticated
  USING ((SELECT public.is_portal_admin()))
  WITH CHECK ((SELECT public.is_portal_admin()));

-- 3m. dealer_stock_allocation (consolidate INSERT & UPDATE)
DROP POLICY IF EXISTS "Admin can insert dealer stock" ON public.dealer_stock_allocation;
DROP POLICY IF EXISTS "Dealer can insert own fertilizer tracking" ON public.dealer_stock_allocation;
CREATE POLICY "Authenticated can insert permitted dealer stock"
  ON public.dealer_stock_allocation FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_portal_admin())
    OR (dealer_id IN (SELECT d.id FROM public.dealers d WHERE d.portal_email = ((SELECT auth.jwt()) ->> 'email'::text)))
    OR (dealer_id = (SELECT public.current_dealer_id()))
  );

DROP POLICY IF EXISTS "Admin can update dealer stock" ON public.dealer_stock_allocation;
DROP POLICY IF EXISTS "Dealer can update own fertilizer tracking" ON public.dealer_stock_allocation;
CREATE POLICY "Authenticated can update permitted dealer stock"
  ON public.dealer_stock_allocation FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_portal_admin())
    OR (dealer_id IN (SELECT d.id FROM public.dealers d WHERE d.portal_email = ((SELECT auth.jwt()) ->> 'email'::text)))
    OR (dealer_id = (SELECT public.current_dealer_id()))
  )
  WITH CHECK (
    (SELECT public.is_portal_admin())
    OR (dealer_id IN (SELECT d.id FROM public.dealers d WHERE d.portal_email = ((SELECT auth.jwt()) ->> 'email'::text)))
    OR (dealer_id = (SELECT public.current_dealer_id()))
  );

-- 3n. stock_inventory_lines (keep public SELECT, consolidate INSERT/UPDATE/DELETE)
DROP POLICY IF EXISTS "Admin manage all stock inventory" ON public.stock_inventory_lines;
DROP POLICY IF EXISTS "View stock inventory" ON public.stock_inventory_lines;
DROP POLICY IF EXISTS "Dealer insert own stock inventory" ON public.stock_inventory_lines;
DROP POLICY IF EXISTS "Dealer update own stock inventory" ON public.stock_inventory_lines;
DROP POLICY IF EXISTS "Dealer delete own stock inventory" ON public.stock_inventory_lines;

CREATE POLICY "Authenticated can insert permitted stock inventory"
  ON public.stock_inventory_lines FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_portal_admin())
    OR ((SELECT public.is_dealer_portal_user()) AND (dealer_id = (SELECT public.current_dealer_id())))
  );
CREATE POLICY "Authenticated can update permitted stock inventory"
  ON public.stock_inventory_lines FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_portal_admin())
    OR ((SELECT public.is_dealer_portal_user()) AND (dealer_id = (SELECT public.current_dealer_id())))
  )
  WITH CHECK (
    (SELECT public.is_portal_admin())
    OR ((SELECT public.is_dealer_portal_user()) AND (dealer_id = (SELECT public.current_dealer_id())))
  );
CREATE POLICY "Authenticated can delete permitted stock inventory"
  ON public.stock_inventory_lines FOR DELETE TO authenticated
  USING (
    (SELECT public.is_portal_admin())
    OR ((SELECT public.is_dealer_portal_user()) AND (dealer_id = (SELECT public.current_dealer_id())))
  );

-- 3o. dealers (consolidate authenticated SELECT and DELETE; keep anon SELECT untouched)
DROP POLICY IF EXISTS "Admin can delete dealers" ON public.dealers;
DROP POLICY IF EXISTS "Officers can delete own dealers" ON public.dealers;
CREATE POLICY "Authenticated can delete permitted dealers"
  ON public.dealers FOR DELETE TO authenticated
  USING (
    (SELECT public.is_portal_admin())
    OR ((SELECT public.is_officer_user()) AND (created_by = (SELECT auth.uid())))
  );

DROP POLICY IF EXISTS "Admin can view all dealers" ON public.dealers;
DROP POLICY IF EXISTS "Dealers can view own dealer record" ON public.dealers;
DROP POLICY IF EXISTS "Members can view non-officer dealers" ON public.dealers;
DROP POLICY IF EXISTS "Officers can view jurisdiction dealers" ON public.dealers;
CREATE POLICY "Authenticated can view permitted dealers"
  ON public.dealers FOR SELECT TO authenticated
  USING (
    (SELECT public.is_portal_admin())
    OR (created_by = (SELECT auth.uid()))
    OR (
      (SELECT public.is_dealer_portal_user())
      AND (
        (portal_email = lower(COALESCE(((SELECT auth.jwt()) ->> 'email'::text), ''::text)))
        OR (id = (SELECT public.current_dealer_id()))
      )
    )
    OR (
      (SELECT public.is_officer_user())
      AND (
        EXISTS (
          SELECT 1
          FROM public.current_officer_jurisdiction() j(district, mandal, district_level)
          WHERE (
            (j.district_level AND (public.location_key(dealers.district) = public.location_key(j.district)) AND (public.location_key(j.district) <> ''::text))
            OR ((NOT j.district_level) AND (public.location_key(dealers.district) = public.location_key(j.district)) AND (public.location_key(dealers.mandal) = public.location_key(j.mandal)) AND (public.location_key(j.mandal) <> ''::text))
          )
        )
      )
    )
    OR (
      (NOT (SELECT public.is_portal_admin()))
      AND (NOT (SELECT public.is_officer_user()))
      AND ((created_by IS NULL) OR (NOT public.dealer_created_by_officer(created_by)))
    )
  );
