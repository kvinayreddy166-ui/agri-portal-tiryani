# Create Officer Hub

> 36 nodes · cohesion 0.09

## Key Concepts

- **20261105000000_create_officer_hub_and_records.sql** (19 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **public.officer_profiles** (19 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **public.officer_statutory_orders** (8 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **public.officer_inspections** (7 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **public.officer_samples** (7 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **public.handle_updated_at()** (5 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **handle_updated_at_officer_inspections** (3 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **handle_updated_at_officer_profiles** (3 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **handle_updated_at_officer_samples** (3 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **handle_updated_at_officer_statutory_orders** (3 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **20261111000000_officer_records_dedupe.sql** (3 connections) — `supabase/migrations/20261111000000_officer_records_dedupe.sql`
- **20261113000000_officer_dealer_management.sql** (3 connections) — `supabase/migrations/20261113000000_officer_dealer_management.sql`
- **protect_officer_jurisdiction** (3 connections) — `supabase/migrations/20261214000000_lock_officer_jurisdiction_fields.sql`
- **idx_officer_inspections_officer_date** (2 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **idx_officer_inspections_type** (2 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **idx_officer_profiles_district_mandal** (2 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **idx_officer_profiles_email** (2 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **idx_officer_profiles_phone** (2 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **idx_officer_samples_date** (2 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **idx_officer_samples_officer** (2 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **idx_officer_statutory_orders_date** (2 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **idx_officer_statutory_orders_officer** (2 connections) — `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- **idx_officer_orders_reply_deadline** (2 connections) — `supabase/migrations/20261106000000_enforcement_tracker.sql`
- **officer_inspections_officer_record_key** (2 connections) — `supabase/migrations/20261111000000_officer_records_dedupe.sql`
- **officer_samples_officer_commodity_code_key** (2 connections) — `supabase/migrations/20261111000000_officer_records_dedupe.sql`
- *... and 11 more nodes in this community*

## Relationships

- [20261240000000 Security Framework.Sql: Securi](20261240000000_Security_Framework.Sql-_Securi.md) (5 shared connections)
- [Add Dealer Stock](Add_Dealer_Stock.md) (4 shared connections)
- [Create Tour Diary](Create_Tour_Diary.md) (4 shared connections)
- [Postgres Best Practices](Postgres_Best_Practices.md) (2 shared connections)
- [Dno Target Allocations](Dno_Target_Allocations.md) (1 shared connections)
- [Create Officer Email](Create_Officer_Email.md) (1 shared connections)
- [20261106000000 Enforcement Tracker.Sql: Enfor](20261106000000_Enforcement_Tracker.Sql-_Enfor.md) (1 shared connections)

## Source Files

- `supabase/migrations/20261105000000_create_officer_hub_and_records.sql`
- `supabase/migrations/20261106000000_enforcement_tracker.sql`
- `supabase/migrations/20261111000000_officer_records_dedupe.sql`
- `supabase/migrations/20261113000000_officer_dealer_management.sql`
- `supabase/migrations/20261205000000_dealer_jurisdiction_rls.sql`
- `supabase/migrations/20261214000000_lock_officer_jurisdiction_fields.sql`
- `supabase/migrations/20261240000000_security_framework.sql`

## Audit Trail

- EXTRACTED: 74 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*