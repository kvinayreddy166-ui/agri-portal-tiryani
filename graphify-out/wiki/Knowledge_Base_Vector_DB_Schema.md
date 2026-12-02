# Knowledge Base Vector DB Schema

> 38 nodes · cohesion 0.10

## Key Concepts

- **20260913120000_create_knowledge_base.sql** (32 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **public.knowledge_documents** (20 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **public.knowledge_chunks** (10 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **public.knowledge_document_categories** (7 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **public.knowledge_queries** (7 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **public.knowledge_processing_jobs** (4 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **public.knowledge_keyword_search()** (4 connections) — `supabase/migrations/20260913120100_knowledge_rpc.sql`
- **public.knowledge_vector_search()** (4 connections) — `supabase/migrations/20260913120100_knowledge_rpc.sql`
- **handle_updated_at_knowledge_categories** (3 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **handle_updated_at_knowledge_documents** (3 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **knowledge_chunks_fts_trigger** (3 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **public.handle_updated_at()** (3 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **public.knowledge_categories** (3 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **public.knowledge_feedback** (3 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **auth** (3 connections)
- **idx_knowledge_chunks_chunk_index** (2 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **idx_knowledge_chunks_document_id** (2 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **idx_knowledge_chunks_embedding** (2 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **idx_knowledge_chunks_fts** (2 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **idx_knowledge_doc_categories_cat** (2 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **idx_knowledge_doc_categories_doc** (2 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **idx_knowledge_documents_created_at** (2 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **idx_knowledge_documents_document_date** (2 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **idx_knowledge_documents_document_type** (2 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- **idx_knowledge_documents_file_hash** (2 connections) — `supabase/migrations/20260913120000_create_knowledge_base.sql`
- *... and 13 more nodes in this community*

## Relationships

- [Postgres Best Practices](Postgres_Best_Practices.md) (3 shared connections)
- [Create Officer Email](Create_Officer_Email.md) (2 shared connections)
- [Add Dealer Stock](Add_Dealer_Stock.md) (2 shared connections)
- [Create Officer Document](Create_Officer_Document.md) (1 shared connections)

## Source Files

- `supabase/migrations/20260913120000_create_knowledge_base.sql`
- `supabase/migrations/20260913120100_knowledge_rpc.sql`
- `supabase/migrations/20261130000000_postgres_best_practices_remediation.sql`

## Audit Trail

- EXTRACTED: 81 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*