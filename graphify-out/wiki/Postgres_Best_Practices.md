# Postgres Best Practices

> 36 nodes · cohesion 0.07

## Key Concepts

- **public.dealers** (20 connections)
- **20261130000000_postgres_best_practices_remediation.sql** (12 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **20261216000000_optimize_dealers_rls_performance.sql** (4 connections) — `supabase/migrations/20261216000000_optimize_dealers_rls_performance.sql`
- **public.record_dealer_login()** (3 connections) — `supabase/migrations/20260612161000_dealer_last_login_tracking.sql`
- **public.fertilizer_calculation_records** (3 connections) — `supabase/migrations/20260614103000_fertilizer_calculator_single_engine.sql`
- **public.site_hits** (3 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **idx_dealers_category_name** (2 connections) — `supabase/migrations/20260606100000_pwa_performance_optimization.sql`
- **idx_dealers_name** (2 connections) — `supabase/migrations/20260606100000_pwa_performance_optimization.sql`
- **20260612161000_dealer_last_login_tracking.sql** (2 connections) — `supabase/migrations/20260612161000_dealer_last_login_tracking.sql`
- **idx_dealers_last_login_at** (2 connections) — `supabase/migrations/20260612161000_dealer_last_login_tracking.sql`
- **20261121000000_dealer_district_mandal.sql** (2 connections) — `supabase/migrations/20261121000000_dealer_district_mandal.sql`
- **idx_dealers_district** (2 connections) — `supabase/migrations/20261121000000_dealer_district_mandal.sql`
- **idx_dealers_mandal** (2 connections) — `supabase/migrations/20261121000000_dealer_district_mandal.sql`
- **idx_crop_data_crop_id** (2 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **idx_dealers_portal_email** (2 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **idx_fertilizer_calculation_records_created_by** (2 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **idx_knowledge_documents_created_by** (2 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **idx_knowledge_documents_superseded_by** (2 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **idx_officer_document_archive_parent_id** (2 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **idx_site_hits_viewed_at** (2 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **idx_site_hits_visitor_id** (2 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **public.current_dealer_id()** (2 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **public.is_dealer_portal_user()** (2 connections) — `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- **20261204000000_dealer_dedupe_and_unique_keys.sql** (2 connections) — `supabase/migrations/20261204000000_dealer_dedupe_and_unique_keys.sql`
- **dealers_category_ifms_key** (2 connections) — `supabase/migrations/20261204000000_dealer_dedupe_and_unique_keys.sql`
- *... and 11 more nodes in this community*

## Relationships

- [20261240000000 Security Framework.Sql: Securi](20261240000000_Security_Framework.Sql-_Securi.md) (4 shared connections)
- [Knowledge Base Vector DB Schema](Knowledge_Base_Vector_DB_Schema.md) (3 shared connections)
- [Create Officer Hub](Create_Officer_Hub.md) (2 shared connections)
- [Core Supabase Public Tables](Core_Supabase_Public_Tables.md) (2 shared connections)
- [Create Tour Diary](Create_Tour_Diary.md) (1 shared connections)
- [Create Officer Email](Create_Officer_Email.md) (1 shared connections)
- [Add Dealer Stock](Add_Dealer_Stock.md) (1 shared connections)
- [Create Officer Document](Create_Officer_Document.md) (1 shared connections)

## Source Files

- `supabase/migrations/20260606100000_pwa_performance_optimization.sql`
- `supabase/migrations/20260612161000_dealer_last_login_tracking.sql`
- `supabase/migrations/20260614103000_fertilizer_calculator_single_engine.sql`
- `supabase/migrations/20261121000000_dealer_district_mandal.sql`
- `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`
- `supabase/migrations/20261204000000_dealer_dedupe_and_unique_keys.sql`
- `supabase/migrations/20261216000000_optimize_dealers_rls_performance.sql`
- `supabase/migrations/20261217000000_dealer_directory_aggregates.sql`
- `supabase/migrations/20261240000000_security_framework.sql`

## Audit Trail

- EXTRACTED: 58 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*