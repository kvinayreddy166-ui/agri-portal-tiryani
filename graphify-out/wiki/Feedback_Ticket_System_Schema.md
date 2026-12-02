# Feedback Ticket System Schema

> 41 nodes · cohesion 0.09

## Key Concepts

- **20261231000000_create_feedback_system.sql** (26 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **public.feedback** (19 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **20261232000000_feedback_advanced.sql** (14 connections) — `supabase/migrations/20261232000000_feedback_advanced.sql`
- **public.notifications** (8 connections) — `supabase/migrations/20261232000000_feedback_advanced.sql`
- **public.feedback_activity** (7 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **public.feedback_responses** (7 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **public.feedback_votes** (5 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **public.feedback_log_ticket_activity()** (4 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **feedback_assign_ticket_number_trigger** (3 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **feedback_log_response_activity_trigger** (3 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **feedback_log_ticket_activity_trigger** (3 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **feedback_sync_vote_count_trigger** (3 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **handle_updated_at_feedback** (3 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **public.feedback_log_response_activity()** (3 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **public.feedback_sync_vote_count()** (3 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **notifications_guard_update_trigger** (3 connections) — `supabase/migrations/20261232000000_feedback_advanced.sql`
- **public.feedback_notify_response()** (3 connections) — `supabase/migrations/20261232000000_feedback_advanced.sql`
- **idx_feedback_activity_created** (2 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **idx_feedback_activity_feedback** (2 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **idx_feedback_category** (2 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **idx_feedback_created_at** (2 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **idx_feedback_module** (2 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **idx_feedback_responses_created** (2 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **idx_feedback_responses_feedback** (2 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- **idx_feedback_status** (2 connections) — `supabase/migrations/20261231000000_create_feedback_system.sql`
- *... and 16 more nodes in this community*

## Relationships

- [Add Dealer Stock](Add_Dealer_Stock.md) (8 shared connections)
- [Create Officer Email](Create_Officer_Email.md) (1 shared connections)

## Source Files

- `supabase/migrations/20261231000000_create_feedback_system.sql`
- `supabase/migrations/20261232000000_feedback_advanced.sql`

## Audit Trail

- EXTRACTED: 86 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*