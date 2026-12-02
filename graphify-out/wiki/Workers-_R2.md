# Workers: R2

> 32 nodes · cohesion 0.14

## Key Concepts

- **src/index.ts** (17 connections) — `workers/agronix-storage-api/src/index.ts`
- **r2.ts** (16 connections) — `workers/agronix-storage-api/src/r2.ts`
- **fetch()** (12 connections) — `workers/agronix-storage-api/src/index.ts`
- **worker.test.ts** (10 connections) — `workers/agronix-storage-api/test/worker.test.ts`
- **auth.ts** (9 connections) — `workers/agronix-storage-api/src/auth.ts`
- **src/types.ts** (8 connections) — `workers/agronix-storage-api/src/types.ts`
- **uploadDocumentToR2()** (6 connections) — `workers/agronix-storage-api/src/r2.ts`
- **authenticateRequest()** (5 connections) — `workers/agronix-storage-api/src/auth.ts`
- **Env** (5 connections) — `workers/agronix-storage-api/src/types.ts`
- **AuthenticatedUser** (4 connections) — `workers/agronix-storage-api/src/types.ts`
- **isUserAuthorizedForPath()** (3 connections) — `workers/agronix-storage-api/src/auth.ts`
- **verifyJwtSignature()** (3 connections) — `workers/agronix-storage-api/src/auth.ts`
- **deleteDocumentFromR2()** (3 connections) — `workers/agronix-storage-api/src/r2.ts`
- **getDocumentFromR2()** (3 connections) — `workers/agronix-storage-api/src/r2.ts`
- **probeR2Health()** (3 connections) — `workers/agronix-storage-api/src/r2.ts`
- **HealthResponse** (3 connections) — `workers/agronix-storage-api/src/types.ts`
- **UploadResponse** (3 connections) — `workers/agronix-storage-api/src/types.ts`
- **base64UrlDecode()** (2 connections) — `workers/agronix-storage-api/src/auth.ts`
- **base64UrlToUint8Array()** (2 connections) — `workers/agronix-storage-api/src/auth.ts`
- **appendCorsHeaders()** (2 connections) — `workers/agronix-storage-api/src/index.ts`
- **getCorsHeaders()** (2 connections) — `workers/agronix-storage-api/src/index.ts`
- **jsonResponse()** (2 connections) — `workers/agronix-storage-api/src/index.ts`
- **logDocumentAudit()** (2 connections) — `workers/agronix-storage-api/src/index.ts`
- **computeBufferSha256()** (2 connections) — `workers/agronix-storage-api/src/r2.ts`
- **sanitizeIdSegment()** (2 connections) — `workers/agronix-storage-api/src/r2.ts`
- *... and 7 more nodes in this community*

## Relationships

- [Auth Stepper & OTP Components](Auth_Stepper_&_OTP_Components.md) (1 shared connections)

## Source Files

- `workers/agronix-storage-api/src/auth.ts`
- `workers/agronix-storage-api/src/index.ts`
- `workers/agronix-storage-api/src/r2.ts`
- `workers/agronix-storage-api/src/types.ts`
- `workers/agronix-storage-api/test/worker.test.ts`

## Audit Trail

- EXTRACTED: 70 (100%)
- INFERRED: 0 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*