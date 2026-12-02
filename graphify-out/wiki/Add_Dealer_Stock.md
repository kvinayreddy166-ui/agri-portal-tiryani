# Add Dealer Stock

> 31 nodes · cohesion 0.11

## Key Concepts

- **auth.users** (31 connections)
- **dealers** (13 connections) — `supabase/migrations/20260524151733_initial_schema.sql`
- **public.provision_dealer_portal_login()** (6 connections) — `supabase/migrations/20260530160000_dealer_provision_login_rpc.sql`
- **public.provision_dealer_portal_login()** (6 connections) — `supabase/migrations/20260530170000_fix_dealer_auth_schema.sql`
- **public.provision_dealer_portal_login()** (6 connections) — `supabase/migrations/20260530180000_fix_dealer_saltgen.sql`
- **public.provision_dealer_portal_login()** (6 connections) — `supabase/migrations/20260530190000_fix_dealer_provision_ambiguous.sql`
- **public.provision_dealer_portal_login()** (6 connections) — `supabase/migrations/20261240000000_security_framework.sql`
- **auth.identities** (5 connections)
- **d** (5 connections)
- **dealer_stock_allocation** (4 connections) — `supabase/migrations/20260525021919_add_dealer_stock_tracking.sql`
- **20260525021919_add_dealer_stock_tracking.sql** (3 connections) — `supabase/migrations/20260525021919_add_dealer_stock_tracking.sql`
- **20260529100000_subsidy_and_dealer_category.sql** (3 connections) — `supabase/migrations/20260529100000_subsidy_and_dealer_category.sql`
- **public.provision_all_dealer_portal_logins()** (3 connections) — `supabase/migrations/20260530160000_dealer_provision_login_rpc.sql`
- **user_id** (3 connections)
- **public.feedback_notify_admin()** (3 connections) — `supabase/migrations/20261232000000_feedback_advanced.sql`
- **public.feedback_notify_status_change()** (3 connections) — `supabase/migrations/20261232000000_feedback_advanced.sql`
- **idx_dealer_stock_dealer_id** (2 connections) — `supabase/migrations/20260525021919_add_dealer_stock_tracking.sql`
- **idx_dealer_stock_fertilizer** (2 connections) — `supabase/migrations/20260525021919_add_dealer_stock_tracking.sql`
- **idx_dealers_category** (2 connections) — `supabase/migrations/20260529100000_subsidy_and_dealer_category.sql`
- **idx_subsidy_program** (2 connections) — `supabase/migrations/20260529100000_subsidy_and_dealer_category.sql`
- **subsidy_cell_records** (2 connections) — `supabase/migrations/20260529100000_subsidy_and_dealer_category.sql`
- **20260530140000_dealer_login_rpc.sql** (2 connections) — `supabase/migrations/20260530140000_dealer_login_rpc.sql`
- **public.get_dealer_login_info()** (2 connections) — `supabase/migrations/20260530140000_dealer_login_rpc.sql`
- **20260530160000_dealer_provision_login_rpc.sql** (2 connections) — `supabase/migrations/20260530160000_dealer_provision_login_rpc.sql`
- **20260530180000_fix_dealer_saltgen.sql** (2 connections) — `supabase/migrations/20260530180000_fix_dealer_saltgen.sql`
- *... and 6 more nodes in this community*

## Relationships

- [Feedback Ticket System Schema](Feedback_Ticket_System_Schema.md) (8 shared connections)
- [20261240000000 Security Framework.Sql: Securi](20261240000000_Security_Framework.Sql-_Securi.md) (4 shared connections)
- [Create Tour Diary](Create_Tour_Diary.md) (4 shared connections)
- [Create Officer Hub](Create_Officer_Hub.md) (4 shared connections)
- [Stock Inventory And](Stock_Inventory_And.md) (2 shared connections)
- [Create Officer Email](Create_Officer_Email.md) (2 shared connections)
- [Knowledge Base Vector DB Schema](Knowledge_Base_Vector_DB_Schema.md) (2 shared connections)
- [20260524151733 Initial Schema.Sql: Initial Sc](20260524151733_Initial_Schema.Sql-_Initial_Sc.md) (1 shared connections)
- [Repair Uploads And](Repair_Uploads_And.md) (1 shared connections)
- [Postgres Best Practices](Postgres_Best_Practices.md) (1 shared connections)
- [20261106000000 Enforcement Tracker.Sql: Enfor](20261106000000_Enforcement_Tracker.Sql-_Enfor.md) (1 shared connections)
- [Create Officer Document](Create_Officer_Document.md) (1 shared connections)

## Source Files

- `supabase/migrations/20260524151733_initial_schema.sql`
- `supabase/migrations/20260525021919_add_dealer_stock_tracking.sql`
- `supabase/migrations/20260529100000_subsidy_and_dealer_category.sql`
- `supabase/migrations/20260530140000_dealer_login_rpc.sql`
- `supabase/migrations/20260530160000_dealer_provision_login_rpc.sql`
- `supabase/migrations/20260530170000_fix_dealer_auth_schema.sql`
- `supabase/migrations/20260530180000_fix_dealer_saltgen.sql`
- `supabase/migrations/20260530190000_fix_dealer_provision_ambiguous.sql`
- `supabase/migrations/20261232000000_feedback_advanced.sql`
- `supabase/migrations/20261240000000_security_framework.sql`

## Audit Trail

- EXTRACTED: 82 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*