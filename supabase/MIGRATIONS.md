# Database Migrations Strategy

`supabase/migrations/` currently contains **128 sequential SQL migrations** (the canonical migration history applied to production).

> **Important:** Do **not** delete or rename already-applied migration files in `supabase/migrations/` without coordinating `supabase migration repair` against the remote `supabase_migrations.schema_migrations` table, or future `supabase db push` runs will diverge.

## Recommended Baseline Workflow (Zero Downtime)

1. Dump the current verified schema from production (schema only, no PII data):
   ```bash
   supabase db dump --schema public -f supabase/schema_baseline_2026_12.sql
   ```
2. Archive historical one-off data cleanup migrations (e.g., dealer name spelling fixes `20261218`–`20261230`) only when provisioning a fresh environment from the baseline dump.
3. For ongoing schema changes, continue adding timestamped migrations under `supabase/migrations/` and avoid committing bulk row-level text cleanups as individual migrations (prefer a single consolidated script or admin SQL job).
