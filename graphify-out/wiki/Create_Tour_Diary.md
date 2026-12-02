# Create Tour Diary

> 21 nodes · cohesion 0.16

## Key Concepts

- **public.delete_officer_account()** (16 connections) — `supabase/migrations/20261116000000_delete_officer_account_rpc.sql`
- **20260902130000_create_tour_diary_tables.sql** (11 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **public.tour_journeys** (7 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **public.tour_diaries** (6 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **public.sample_targets** (5 connections) — `supabase/migrations/20261115000000_sample_targets.sql`
- **public.handle_updated_at()** (4 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **handle_updated_at_holiday_calendar** (3 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **handle_updated_at_tour_diaries** (3 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **handle_updated_at_tour_journeys** (3 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **public.holiday_calendar** (3 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **20261115000000_sample_targets.sql** (3 connections) — `supabase/migrations/20261115000000_sample_targets.sql`
- **idx_holiday_calendar_year** (2 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **idx_tour_diaries_officer_year_month** (2 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **idx_tour_journeys_diary_id** (2 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **idx_tour_journeys_officer_date** (2 connections) — `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- **sample_targets_lookup_idx** (2 connections) — `supabase/migrations/20261115000000_sample_targets.sql`
- **sample_targets_unique_code** (2 connections) — `supabase/migrations/20261115000000_sample_targets.sql`
- **storage.objects** (1 connections)
- **20261116000000_delete_officer_account_rpc.sql** (1 connections) — `supabase/migrations/20261116000000_delete_officer_account_rpc.sql`
- **v_caller_email** (1 connections)
- **v_target_email** (1 connections)

## Relationships

- [Add Dealer Stock](Add_Dealer_Stock.md) (4 shared connections)
- [Create Officer Hub](Create_Officer_Hub.md) (4 shared connections)
- [Create Officer Email](Create_Officer_Email.md) (1 shared connections)
- [Postgres Best Practices](Postgres_Best_Practices.md) (1 shared connections)
- [20261106000000 Enforcement Tracker.Sql: Enfor](20261106000000_Enforcement_Tracker.Sql-_Enfor.md) (1 shared connections)
- [Create Officer Document](Create_Officer_Document.md) (1 shared connections)

## Source Files

- `supabase/migrations/20260902130000_create_tour_diary_tables.sql`
- `supabase/migrations/20261115000000_sample_targets.sql`
- `supabase/migrations/20261116000000_delete_officer_account_rpc.sql`

## Audit Trail

- EXTRACTED: 46 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*