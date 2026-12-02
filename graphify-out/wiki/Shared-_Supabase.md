# Shared: Supabase

> 46 nodes · cohesion 0.09

## Key Concepts

- **AuthContext.tsx** (116 connections) — `project/src/shared/context/AuthContext.tsx`
- **supabase.ts** (81 connections) — `project/src/shared/lib/supabase.ts`
- **AuthProvider()** (26 connections) — `project/src/shared/context/AuthContext.tsx`
- **dealerAuth.ts** (12 connections) — `project/src/features/auth/lib/dealerAuth.ts`
- **securityAudit.ts** (11 connections) — `project/src/shared/lib/securityAudit.ts`
- **normalizePhone()** (9 connections) — `project/src/features/auth/lib/dealerAuth.ts`
- **applySession()** (8 connections) — `project/src/shared/context/AuthContext.tsx`
- **dealerEmailFromPhone()** (7 connections) — `project/src/features/auth/lib/dealerAuth.ts`
- **setStorageActiveUser()** (6 connections) — `project/src/shared/lib/safeStorage.ts`
- **isAdmin()** (6 connections) — `project/src/shared/lib/supabase.ts`
- **isDealerUser()** (5 connections) — `project/src/shared/lib/supabase.ts`
- **callRpc()** (4 connections) — `project/src/shared/lib/securityAudit.ts`
- **checkLoginThrottle()** (4 connections) — `project/src/shared/lib/securityAudit.ts`
- **logSecurityEvent()** (4 connections) — `project/src/shared/lib/securityAudit.ts`
- **recordLoginAttempt()** (4 connections) — `project/src/shared/lib/securityAudit.ts`
- **getDealerIdFromUser()** (4 connections) — `project/src/shared/lib/supabase.ts`
- **isElevatedOfficerUser()** (4 connections) — `project/src/shared/lib/supabase.ts`
- **isOfficerUser()** (4 connections) — `project/src/shared/lib/supabase.ts`
- **isTestUser()** (4 connections) — `project/src/shared/lib/supabase.ts`
- **isValidDealerPassword()** (3 connections) — `project/src/features/auth/lib/dealerAuth.ts`
- **isDealerRpcMissing()** (3 connections) — `project/src/features/auth/lib/dealerLoginMessages.ts`
- **buildPayload()** (3 connections) — `project/src/features/dealer-stock/pages/DealerManagement.tsx`
- **handleAdd()** (3 connections) — `project/src/features/dealer-stock/pages/DealerManagement.tsx`
- **getInitialPersistedSession()** (3 connections) — `project/src/shared/context/AuthContext.tsx`
- **clearPersistedSupabaseAuth()** (3 connections) — `project/src/shared/lib/supabase.ts`
- *... and 21 more nodes in this community*

## Relationships

- [Dealer Stock: Dealer Management](Dealer_Stock-_Dealer_Management.md) (17 shared connections)
- [Sampling Hub](Sampling_Hub.md) (15 shared connections)
- [Crop Management & KB Nav](Crop_Management_&_KB_Nav.md) (14 shared connections)
- [Auth Stepper & OTP Components](Auth_Stepper_&_OTP_Components.md) (11 shared connections)
- [Document Directory & Cloud URLs](Document_Directory_&_Cloud_URLs.md) (11 shared connections)
- [Auth: Login](Auth-_Login.md) (7 shared connections)
- [Officer Auth Profiles & Types](Officer_Auth_Profiles_&_Types.md) (7 shared connections)
- [Agrochemicals Cards & Toxicity UI](Agrochemicals_Cards_&_Toxicity_UI.md) (7 shared connections)
- [Fertilizer Seizure & Export Actions](Fertilizer_Seizure_&_Export_Actions.md) (6 shared connections)
- [Covering Letter Modal](Covering_Letter_Modal.md) (5 shared connections)
- [SoilGrids Estimation Service](SoilGrids_Estimation_Service.md) (4 shared connections)
- [Shared: Safe Storage](Shared-_Safe_Storage.md) (4 shared connections)

## Source Files

- `project/src/features/auth/lib/dealerAuth.ts`
- `project/src/features/auth/lib/dealerLoginMessages.ts`
- `project/src/features/dealer-stock/pages/DealerManagement.tsx`
- `project/src/shared/context/AuthContext.tsx`
- `project/src/shared/lib/safeStorage.ts`
- `project/src/shared/lib/securityAudit.ts`
- `project/src/shared/lib/supabase.ts`

## Audit Trail

- EXTRACTED: 270 (100%)
- INFERRED: 1 (0%)
- AMBIGUOUS: 0 (0%)

---

*Part of the graphify knowledge wiki. See [index](index.md) to navigate.*