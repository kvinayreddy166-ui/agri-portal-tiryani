# Create Officer Email

> 28 nodes · cohesion 0.11

## Key Concepts

- **public** (16 connections)
- **public.officer_email_otps** (8 connections) — `supabase/migrations/20261105010000_create_officer_email_otps.sql`
- **public.cleanup_stale_push_subscriptions()** (7 connections) — `supabase/migrations/20261234000000_push_subscriptions.sql`
- **private.notifications_dispatch_push()** (7 connections) — `supabase/migrations/20261235000000_notifications_push_trigger.sql`
- **public.consume_officer_email_otp()** (6 connections) — `supabase/migrations/20261242000000_harden_otp_and_officer_profiles.sql`
- **20261105010000_create_officer_email_otps.sql** (4 connections) — `supabase/migrations/20261105010000_create_officer_email_otps.sql`
- **v_record** (4 connections)
- **public.push_subscriptions** (4 connections) — `supabase/migrations/20261234000000_push_subscriptions.sql`
- **public.save_officer_email_otp()** (3 connections) — `supabase/migrations/20261105010000_create_officer_email_otps.sql`
- **public.verify_officer_email_otp()** (3 connections) — `supabase/migrations/20261105010000_create_officer_email_otps.sql`
- **public.list_allocation_officers()** (3 connections) — `supabase/migrations/20261117000000_dno_target_allocations.sql`
- **20261234000000_push_subscriptions.sql** (3 connections) — `supabase/migrations/20261234000000_push_subscriptions.sql`
- **anon** (3 connections)
- **authenticated** (3 connections)
- **20261235000000_notifications_push_trigger.sql** (3 connections) — `supabase/migrations/20261235000000_notifications_push_trigger.sql`
- **notifications_dispatch_push_trigger** (3 connections) — `supabase/migrations/20261235000000_notifications_push_trigger.sql`
- **public.verify_officer_email_otp()** (3 connections) — `supabase/migrations/20261238000000_reset_password_otp_consumption_fix.sql`
- **20261242000000_harden_otp_and_officer_profiles.sql** (3 connections) — `supabase/migrations/20261242000000_harden_otp_and_officer_profiles.sql`
- **public.verify_officer_email_otp()** (3 connections) — `supabase/migrations/20261242000000_harden_otp_and_officer_profiles.sql`
- **idx_officer_otps_lookup** (2 connections) — `supabase/migrations/20261105010000_create_officer_email_otps.sql`
- **v_id** (2 connections)
- **idx_push_subscriptions_user_id** (2 connections) — `supabase/migrations/20261234000000_push_subscriptions.sql`
- **private.push_notify_config** (2 connections) — `supabase/migrations/20261235000000_notifications_push_trigger.sql`
- **cfg** (1 connections)
- **cron.job** (1 connections)
- *... and 3 more nodes in this community*

## Relationships

- [20261240000000 Security Framework.Sql: Securi](20261240000000_Security_Framework.Sql-_Securi.md) (4 shared connections)
- [Crop Intelligence SQL Schema](Crop_Intelligence_SQL_Schema.md) (4 shared connections)
- [Add Dealer Stock](Add_Dealer_Stock.md) (2 shared connections)
- [Knowledge Base Vector DB Schema](Knowledge_Base_Vector_DB_Schema.md) (2 shared connections)
- [Postgres Best Practices](Postgres_Best_Practices.md) (1 shared connections)
- [Create Officer Document](Create_Officer_Document.md) (1 shared connections)
- [Create Tour Diary](Create_Tour_Diary.md) (1 shared connections)
- [Dno Target Allocations](Dno_Target_Allocations.md) (1 shared connections)
- [Create Officer Hub](Create_Officer_Hub.md) (1 shared connections)
- [Feedback Ticket System Schema](Feedback_Ticket_System_Schema.md) (1 shared connections)

## Source Files

- `supabase/migrations/20261105010000_create_officer_email_otps.sql`
- `supabase/migrations/20261117000000_dno_target_allocations.sql`
- `supabase/migrations/20261234000000_push_subscriptions.sql`
- `supabase/migrations/20261235000000_notifications_push_trigger.sql`
- `supabase/migrations/20261238000000_reset_password_otp_consumption_fix.sql`
- `supabase/migrations/20261242000000_harden_otp_and_officer_profiles.sql`

## Audit Trail

- EXTRACTED: 60 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*