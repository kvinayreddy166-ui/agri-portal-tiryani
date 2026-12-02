# Project Structure

AGRONIX / Tiryani AgriPortal — repository layout after directory audit & restructuring.

## Repository root

```text
agri-portal-tiryani/
├── supabase/                  # CANONICAL Supabase project (118 migrations, 10 Edge Functions + _shared/, 4 SQL scripts)
├── workers/                   # Cloudflare Workers (agronix-storage-api for R2 storage + Vitest suite)
├── project/                   # The Vite SPA + Capacitor Android app (all application code lives here)
├── docs/                      # Architecture, module, security, R2, backup docs + AGRONIX-Project-Intro.pdf
├── .github/workflows/         # CI (lint, typecheck, test, build), Lighthouse CI, security checks
├── vercel.json                # Root Vercel SPA config (directory-agnostic)
├── package.json               # Root script runner deps (@supabase/supabase-js, xlsx)
├── AGENTS.md                  # AI Knowledge Base / RAG & project instructions
├── DESIGN.md · PRODUCT.md     # Design system & product specification schemas
└── README.md
```

External development & agent artifacts live outside the production repo in `G:\AGRONIX-DEV\` (`agent-instructions/`, `prompts/`, `skills/`, `code-reviews/`, `audit-reports/`, `scratch/`, `backups/`).

## `project/` — application package

```text
project/
├── index.html                 # Vite entry (loads /src/app/main.tsx)
├── package.json               # App deps & scripts (dev, build, lint, typecheck, test)
├── vite.config.js · tailwind.config.js · postcss.config.js · eslint.config.js
├── tsconfig.json · tsconfig.app.json · tsconfig.node.json · vitest.config.ts
├── capacitor.config.ts · vercel.json · lighthouserc.json
├── android/                   # Capacitor Android wrapper
├── dist/                      # Build output (generated, gitignored)
├── public/                    # Static assets (data/, fonts/, forms/, icons/, images/, pdfjs/, screenshots/, templates/, service-worker.js, manifest.webmanifest)
├── assets/                    # Non-bundled reference datasets (data/) & design/format references (reference/)
├── scripts/                   # Active build, media optimization, and seed/DB maintenance scripts (+ scripts/data/)
└── src/                       # Application source
```

## `project/src/` — source layout

```text
src/
├── app/                       # Application shell (main.tsx, App.tsx, Layout.tsx, index.css, components/, router/)
│   ├── components/            #   App-shell UI (ErrorBoundary, MobileBottomNav, ModuleDirectory, NotificationBell, OfflineScreen, SEO)
│   └── router/                #   paths.ts, lazyPages.ts, PageSwitch.tsx, loading.tsx, navigation.ts
│
├── features/                  # Self-contained business modules (pages + components + hooks + lib + services + data)
│   ├── agrochemicals/         #   Pesticide/fertilizer DB + crop-pest insecticide explorer
│   ├── auth/                  #   Login, OfficerSignUp, ForgotPassword, PublicOfficerTools, dealer auth/provisioning
│   ├── calculators/           #   6 agronomic calculators + fertilizer/irrigation engines
│   ├── contacts/              #   OfficerContacts + Admin + AEO district list
│   ├── crop-doctor/           #   Crop diagnosis AI tool, crop intelligence & advisory PDFs
│   ├── crop-management/       #   Crop management views & services
│   ├── dashboard/             #   Dashboard, Analytics, charts, weather/mandi/location services
│   ├── dealer-stock/          #   Dealer portal, stock inventory, receipts/sales, stock analytics & management
│   ├── documents/             #   FileDirectory, GOs & Circulars, download actions
│   ├── farmer-database/       #   FarmerDatabase, ExcelUploads, farmer import
│   ├── feedback/              #   Feedback & admin ticket management
│   ├── knowledge-base/        #   RAG Knowledge Assistant, library, search, processing queue
│   ├── legal/                 #   Disclaimer, Privacy Policy, Security & Trust, Terms
│   ├── officers-toolkit/      #   Inspections, Stop Sale / Seizure / SCN notices, Acts & Orders, Enforcement Tracker, Records Hub
│   ├── sampling-hub/          #   Smart Sampling, Seed/Fertilizer/Pesticide forms, Covering Letters, License Services
│   ├── schemes/               #   FarmMechanization
│   ├── settings/              #   Settings, UserManagement
│   └── tour-diary/            #   TourDiary + IndexedDB/PDF/Excel helpers
│
└── shared/                    # Genuinely cross-feature infrastructure only
    ├── components/            #   Charts (SimpleBarChart), FilePreviewModal + preview/ (PDF/DOCX/Excel/PPTX), reusable ui/
    ├── context/               #   AuthContext, LanguageContext, ThemeContext
    ├── data/                  #   modules.ts, Telangana districts/mandals, ADA locations
    ├── hooks/                 #   useBackButtonOverlay, useDealers, useIdleAutoClose, usePersistentState, useSampleTargets
    ├── lib/                   #   supabase, pagedFetch, excelParser, offlineCache, pwaRecovery, safeStorage, securityAudit, uploadFile
    ├── styles/                #   design-system.css
    ├── types/                 #   database.ts, database.generated.ts
    └── utils/                 #   dateUtils, fileCleanup, financialYear, pdfHelpers, styledExcel, textRepair
```

## Conventions

- **Feature ownership:** Single-feature modals, hooks, data, and utilities live inside their owning `features/<module>/` directory; `shared/` holds only cross-feature primitives.
- **No path aliases:** Relative imports across modules, validated by ESLint, TypeScript (`tsconfig.app.json`), and Vitest.
- **Strict TypeScript:** All source files are `.ts`/`.tsx`; unit tests are colocated as `*.test.ts(x)`.
- **Lazy loading:** Every page under `features/*/pages/` loads dynamically via `app/router/lazyPages.ts`.
