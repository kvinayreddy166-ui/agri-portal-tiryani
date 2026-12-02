# Agents.Md: Agents

> 13 nodes · cohesion 0.22

## Key Concepts

- **Knowledge Base (RAG) Module** (5 connections) — `AGENTS.md`
- **Supabase Backend (Auth, Postgres 17, Storage, Edge Functions)** (5 connections) — `docs/ARCHITECTURE.md`
- **Edge Function: knowledge-process** (4 connections) — `AGENTS.md`
- **PostgreSQL 17 + pgvector + FTS** (4 connections) — `AGENTS.md`
- **Edge Function: knowledge-ask** (3 connections) — `AGENTS.md`
- **Edge Function: knowledge-search** (3 connections) — `AGENTS.md`
- **Ollama Server (bge-m3 & llama3.2)** (3 connections) — `AGENTS.md`
- **AI Unavailable Graceful Degradation** (2 connections) — `AGENTS.md`
- **Knowledge Base RLS & Secret Isolation** (2 connections) — `AGENTS.md`
- **Supabase Storage (knowledge-documents)** (2 connections) — `AGENTS.md`
- **Knowledge Base Module (features/knowledge-base)** (2 connections) — `docs/MODULES.md`
- **Authentication & Roles Module (features/auth)** (1 connections) — `docs/MODULES.md`
- **Subsidy Cell & Schemes Module (features/schemes)** (1 connections) — `docs/MODULES.md`

## Relationships

- [Docs: Project Structure](Docs-_Project_Structure.md) (1 shared connections)
- [Docs: Architecture](Docs-_Architecture.md) (1 shared connections)
- [Docs: Modules](Docs-_Modules.md) (1 shared connections)

## Source Files

- `AGENTS.md`
- `docs/ARCHITECTURE.md`
- `docs/MODULES.md`

## Audit Trail

- EXTRACTED: 18 (90%)
- INFERRED: 2 (10%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*