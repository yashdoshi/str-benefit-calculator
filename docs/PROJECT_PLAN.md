# STR Benefit Calculator — Project Plan

## 1. Architecture Overview

| Layer | Responsibility |
|--------|----------------|
| **App Router** | Marketing (`/`), calculator shells, SSR metadata, route handlers |
| **Server** | Prisma + Postgres (Vercel Marketplace), validation (Zod), orchestration |
| **Client** | React Hook Form, live recalculation (debounced POST `/api/calculate`), charts (Recharts) |
| **Domain** | Pure calculation modules under `src/lib/calc/*` — no React imports |
| **Estimators** | `PropertyEstimator` interface; mock implementation now, API adapter later |

**Data flow**

1. User edits form → normalized `ScenarioInputs` + `AssumptionOverrides`
2. Client POST `/api/calculate` (or server action) → engine returns `ScenarioResult` + trace metadata
3. Save → `POST /api/scenarios` persists JSON payload + optional `ScenarioResult` snapshot
4. Property address blur → `POST /api/property-estimate` returns suggested splits (user may override)

**Deployment**: Next.js on Vercel; `DATABASE_URL` from Vercel Postgres; `prisma migrate deploy` in build or CI.

## 2. Feature Breakdown

- **Inputs**: Property, financing, income, tax, depreciation / cost seg / reinvestment assumptions; per-field overrides
- **Estimation**: Pluggable address estimator (mock); transparent defaults
- **Cost seg table**: Land, building (27.5/39), 15-yr, 7-yr, 5-yr, bonus / non-bonus; annual & cumulative depreciation
- **Tax comparison**: Baseline (no cost seg) vs STR + cost seg; federal / state / total; Y1–Y3 + 5-yr projection
- **Horizons**: 1 / 3 / 5-year summaries with configurable growth rates
- **Reinvestment**: Multiple return presets + custom; FV, cumulative gain, idle opportunity cost
- **CoC**: Initial cash, NCF, tax-adjusted vs baseline
- **UX**: Disclaimers, tooltips, methodology tab, print-friendly summary

## 3. Technical Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| ORM | **Prisma** | Migrations, typed client, fits relational model |
| Forms | **RHF + Zod** | As specified; shared schemas for API + client |
| UI | **shadcn/ui + Tailwind** | Accessible primitives, fast iteration |
| Charts | **Recharts** | SSR-friendly enough with dynamic import; export via SVG/print CSS |
| Auth (phase 1) | **Optional `userId` null** | Scenarios savable without login; extend with auth later |
| Blob | **Deferred** | No PDF/uploads in v1; print view + JSON export |

## 4. Calculation Engine Design (Educational Model)

**Not tax advice.** Simplified marginal model:

- **Taxable income (approx)** = active income + passive income − applicable depreciation − other deductions (minimal in v1)
- **Baseline**: Straight-line depreciation on **building basis only** (land excluded); optional “no STR” = no rental depreciation applied to wage base (user toggle: “apply rental depreciation to tax picture”)
- **Cost seg**: MACRS for 5/7/15-yr; building remainder straight-line; **bonus** on eligible pool in year 1 per user %
- **Shield against active income**: Configurable `depreciationAppliesToActiveIncomePercent` (default 100%) to reflect material participation / facts not modeled in detail

Federal and state use **flat marginal rates** from inputs (not bracket engine).

All numbers carry `source: 'user' | 'estimated' | 'default'` in override metadata where applicable.

## 5. Data Model (Prisma)

- `User` — optional; `id`, `email?`, timestamps
- `Scenario` — `title`, `status` (DRAFT \| SAVED), `parentScenarioId?` (clone), `userId?`, timestamps
- `ScenarioVersion` — `scenarioId`, `version`, `inputs` (Json), `result` (Json?), `createdAt` (immutable snapshot)
- `Scenario` also stores latest `inputs` + `lastResult` for fast load (denormalized; versions are audit trail)

## 6. Folder Structure

```
src/
  app/
    (marketing)/page.tsx          # or app/page.tsx
    calculator/
      page.tsx
      [scenarioId]/page.tsx
    compare/[scenarioId]/page.tsx
    api/
      calculate/route.ts
      scenarios/route.ts
      scenarios/[id]/route.ts
      property-estimate/route.ts
    layout.tsx
    globals.css
  components/
    ui/                            # shadcn
    calculator/                    # sections, summary, tabs
    charts/                        # Recharts wrappers
    layout/                        # nav, disclaimer
  lib/
    calc/                          # pure engines
    db.ts                          # Prisma singleton
    validations/                   # Zod schemas
    property-estimation/           # estimator interface + mock
  types/
    domain.ts                      # shared TS contracts
prisma/
  schema.prisma
docs/
  PROJECT_PLAN.md
```

## 7. Milestone Checklist

- [x] M0: Scaffold Next.js + plan doc
- [x] M1: Prisma schema + initial migration (`prisma/migrations/...`)
- [x] M2: Domain types + calc pipeline + `/api/calculate`
- [x] M3: App shell, marketing page, calculator UI + tabs + charts
- [x] M4: `/api/scenarios` + `/api/scenarios/[id]` + saved routes
- [x] M5: Property estimate API + “Apply address estimate”
- [x] M6: Print-friendly calculator + `.env.example` + `postinstall` / build `prisma generate`
- [ ] M7: Optional analytics/Sentry wiring, sensitivity / waterfall charts, JSON export download

## 8. Assumptions (v1)

- Mid-year convention simplified: half-year in Y1 for MACRS tables where applicable, or user-facing “average” — **documented in Methodology**
- No AMT, NIIT, or state-specific depreciation add-backs
- 5-year projection: same depreciation logic with declining bases; income grows per user %

---

## Troubleshooting: Prisma `P1001` (cannot reach database)

`Can't reach database server at localhost:51214` usually means `DATABASE_URL` points at a **local proxy port** (e.g. from `npx prisma dev` or a tunnel) that is **not running**.

**Fix (pick one):**

1. **Start the database** the URL refers to (local Postgres, Docker, or the Prisma dev proxy), then retry `npx prisma migrate dev` / `deploy`.
2. **Use a real connection string** from Vercel Postgres, Neon, Supabase, etc., in `.env` / `.env.local` as `DATABASE_URL=postgresql://...`.
3. **Stop using a stale URL**: search the repo for `51214` or `localhost` in env files and replace with the current provider string.

The calculator UI works **without** a database; only **save/load** APIs need `DATABASE_URL`.

---

*This document is the living anchor for scope; implementation may phase features per milestones above.*
