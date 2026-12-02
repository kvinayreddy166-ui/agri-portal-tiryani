# Cloudflare R2 Integration

> 24 nodes · cohesion 0.09

## Key Concepts

- **agronix-storage-api Cloudflare Worker** (6 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **Backup & Restore — AGRONIX** (4 connections) — `docs/BACKUP_RESTORE.md`
- **Reversible Lossless gzip Compression & Roundtrip Verification Pipeline** (4 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **public.officer_document_archive Table & Migrations** (4 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **OfficerRecordsHub.tsx Cloud Archive Hub** (4 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **Private Cloudflare R2 Bucket (agronix-officer-records / OFFICER_RECORDS_BUCKET)** (3 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **IndexedDB On-Device Offline Copy Recovery** (2 connections) — `docs/BACKUP_RESTORE.md`
- **rclone Sync to Secondary R2 or Backblaze B2** (2 connections) — `docs/BACKUP_RESTORE.md`
- **Document Auto-Archiving Workflows (ShowCauseNoticeEntry, StopSaleEntry, TourDiary, CoveringLetterModal)** (2 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **IndexedDB Offline Upload Queue & Non-Blocking UX** (2 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **Phase 4 Audit Logging (security_audit_logs, log_security_event RPC, DB Triggers, Worker Events)** (2 connections) — `docs/SECURITY.md`
- **AGRONIX Security Framework** (2 connections) — `docs/SECURITY.md`
- **Phase 2 PostgreSQL RLS, Jurisdiction Scoping & app_metadata RBAC** (2 connections) — `docs/SECURITY.md`
- **SHA-256 Object Integrity Spot-Check & Restore Verification** (1 connections) — `docs/BACKUP_RESTORE.md`
- **Supabase Postgres Managed Backups & pg_dump** (1 connections) — `docs/BACKUP_RESTORE.md`
- **Supabase Storage uploads Bucket** (1 connections) — `docs/BACKUP_RESTORE.md`
- **AGRONIX Cloudflare R2 Storage & Archive Integration** (1 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **Digital Signature Compression Bypass (/ByteRange + /Sig)** (1 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **Tenant Path Isolation & Opaque R2 Object Keys** (1 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **Zero Public Access & Metadata-Only Postgres Principle** (1 connections) — `docs/CLOUDFLARE_R2_INTEGRATION.md`
- **Oversized Future Split Candidate Files** (1 connections) — `docs/FILE_INVENTORY.md`
- **Move RBAC Claims from user_metadata to app_metadata** (1 connections) — `docs/SECURITY.md`
- **Known Security Gaps (Dealer Shared Password Guest@123, Turnstile Activation, Single Session, HSTS Preload)** (1 connections) — `docs/SECURITY.md`
- **R2 Worker Fail-Closed JWT Verification Rationale** (1 connections) — `docs/SECURITY.md`

## Relationships

- No strong cross-community connections detected

## Source Files

- `docs/BACKUP_RESTORE.md`
- `docs/CLOUDFLARE_R2_INTEGRATION.md`
- `docs/FILE_INVENTORY.md`
- `docs/SECURITY.md`

## Audit Trail

- EXTRACTED: 24 (96%)
- INFERRED: 1 (4%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*