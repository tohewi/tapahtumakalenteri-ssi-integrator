# Software Architecture Review

**Date:** 2026-02-19 (updated 2026-02-23 for v7.5)
**Scope:** `scoring-proxy/` (Express backend) and `scoring-ui/` (React frontend)
**Target Architecture:** Modular Monolith with clear module boundaries

---

## 1. Codebase Snapshot

### 1.1 Backend (`scoring-proxy/`)

| File | Lines | Role |
|------|------:|------|
| `lib/ssi-core/client.js` | 1 474 | SSI API integration (GraphQL + web scraping) |
| `routes/management.js` | 550 | Cup management endpoints (10 routes) |
| `routes/staffing.js` | 438 | Staff signup/resign/sync |
| `server.js` | 428 | Express bootstrap, middleware, route mounting |
| `routes/registration.js` | 402 | Public self-registration |
| `lib/services/cup-manage.js` | 356 | Cup management service (pure logic) |
| `lib/services/scoring-service.js` | 284 | Scoring service (pure logic) |
| `lib/staffing/engine.js` | 268 | Staffing business logic |
| `routes/reports.js` | 210 | Report generation |
| `routes/auth-v7.js` | 192 | Authentication routes |
| `routes/scoring.js` | 183 | Score entry endpoints |
| `middleware/errorHandler.js` | 169 | Centralized error handling |
| `lib/session/store.js` | 168 | Session store (Redis/memory) |
| Other libs | ~800 | Logger, email, session, staffing helpers |

**Total backend source:** ~6 100 lines across 36 files.

### 1.2 Frontend (`scoring-ui/src/`)

| File | Lines | Role |
|------|------:|------|
| `App.jsx` | 792 | Scoring app (state machine, all views) |
| `components/ManagePage.jsx` | 689 | Cup management UI (sub-components extracted) |
| `components/TabletScoringView.jsx` | 600 | Tablet scoring view |
| `components/SummaryReportPage.jsx` | 485 | Summary report builder |
| `components/StaffingPage.jsx` | 458 | Staff management UI |
| `components/ReportPage.jsx` | 449 | Detailed report page |
| `TabletApp.jsx` | 441 | Tablet app shell |
| `components/RegisterPage.jsx` | 385 | Self-registration UI |
| `api.js` | 334 | API client |
| `i18n.js` | 329 | Finnish/English translations |
| `components/shared.jsx` | 187 | Shared UI components |
| Other components | ~1 050 | Pickers, buttons, login, manage sub-components, hooks |

**Total frontend source:** ~6 700 lines across 35 files.

### 1.3 Tests

| Suite | Files | Tests | Runtime |
|-------|------:|------:|--------:|
| `scoring-proxy` (vitest) | 13 | 223 | ~11 s |
| `scoring-ui` (vitest/jsdom) | 9 | 190 | ~23 s |
| `proxy.test.js` (node:test, live SSI) | 1 | excluded | manual |
| `session-timeout.test.js` (node:test, live SSI) | 1 | excluded | manual |

**Total automated:** 413 tests, ~35 s combined.

---

## 2. Maintainability Analysis

### 2.1 God Files — High Merge-Conflict Risk

The top merge-conflict hotspots are files where multiple features converge:

| File | Lines | Why it's a problem |
|------|------:|-------------------|
| `ssi-core/client.js` | 1 474 | 29 exported functions covering auth, scoring, participants, squads, management, staffing, scraping. Domain shims exist but actual code not yet moved. |
| `App.jsx` | 792 | Entire scoring flow as a single state machine with inline views. |
| `ManagePage.jsx` | 689 | Sub-components extracted to `components/manage/` but still large. |
| `TabletScoringView.jsx` | 600 | Tablet scoring above 500-line guideline. |
| `management.js` (route) | 550 | 10 endpoints, business logic partially extracted to `cup-manage.js`. |
| `server.js` | 428 | All middleware, rate limiters, and route mounting in one file. |

**Impact:** When two developers (or agent sessions) work on different features that both touch `client.js` or `management.js`, merge conflicts are almost guaranteed.

### 2.2 Coupling Patterns

```
server.js
  ├── routes/management.js ──→ lib/ssi-core/participants.js ──→ lib/ssi-core/client.js
  ├── routes/registration.js ──→ lib/ssi-core/participants.js ──→ lib/ssi-core/client.js
  │                           ──→ lib/ssi-core/graphql.js    ──→ lib/ssi-core/client.js
  ├── routes/staffing.js ──→ lib/ssi-core/participants.js    ──→ lib/ssi-core/client.js
  │                       ──→ lib/ssi-core/management.js     ──→ lib/ssi-core/client.js
  ├── routes/scoring.js ──→ lib/services/scoring-service.js  ──→ lib/ssi-core/scoring.js
  ├── routes/reports.js ──→ lib/ssi-core/management.js       ──→ lib/ssi-core/client.js
  └── routes/auth-v7.js ──→ lib/ssi-core/graphql.js          ──→ lib/ssi-core/client.js
```

Routes now import from domain-specific modules (RFR3 complete). However, the domain modules are re-export shims — actual code still lives in the monolithic `client.js` (1 474 lines).

### 2.3 Pattern Duplication (UI)

Multiple page components repeat the same pattern:
1. `useRememberMe` hook
2. `authed` / `view` / `loading` / `error` / `sessionExpiredMessage` state
3. Login → content view transition
4. Session expiry detection and re-login flow

This was originally duplicated in 5 pages. Three have been migrated to `useAuthenticatedPage` hook (v7.4, RFR6): `ManagePage`, `SummaryReportPage`, `ReportPage`. Remaining with duplicated boilerplate: `StaffingPage`, `App` (scoring).

---

## 3. Recommendations — Maintainability & Merge Conflicts

### 3.1 Move Code from `ssi-core/client.js` into Domain Modules (HIGH PRIORITY)

Current: 1 file, 29 functions, 1 474 lines. Domain re-export shims exist (v7.4) but actual code not yet moved.

Target structure (shims already exist, code movement pending):
```
lib/ssi-core/
  ├── graphql.js          # ssiGraphQL, ssiRefreshJWT, ssiLogin (~80 lines)
  ├── scoring.js          # ssiGetScoringPage, ssiSubmitScore (~100 lines)
  ├── participants.js     # ssiSearchAndAddParticipant, ssiFindAndApprove/Delete,
  │                       # ssiFindCompetitorInMatch, ssiFindParticipantInEvent,
  │                       # ssiSetParticipantSquad, ssiSetMatchParticipantStatus,
  │                       # ssiDeleteMatchParticipant, ssiSetDidNotShow,
  │                       # ssiUndoDidNotShow, ssiTogglePaid,
  │                       # ssiGetCupParticipantStatuses (~700 lines)
  ├── management.js       # ssiGetMatchGroupId, ssiGetMatchOfficials,
  │                       # ssiAddToMatchManagement, ssiRemoveFromMatchManagement,
  │                       # ssiRegisterToTrainerSquad, ssiGetEventStaff (~300 lines)
  ├── http-helpers.js     # parseCookies, formatCookies, ssiFetchPage (~80 lines)
  └── index.js            # barrel re-export (unchanged API surface)
```

**Benefit:** Each route file only touches its domain module. Parallel work on scoring vs. management vs. staffing won't conflict in the SSI layer.

**Migration:** Keep `index.js` barrel export so existing imports don't break. Migrate route imports to domain modules gradually.

### 3.2 Continue Service Layer Extraction (MEDIUM PRIORITY)

`management.js` reduced from 890→550 lines (v7.4) via `cup-manage.js` extraction. `scoring.js` uses `scoring-service.js`. Remaining routes (`staffing.js` at 438 lines, `registration.js` at 402 lines) still have inline business logic.

```
routes/staffing.js          → thin handlers (validation, response)
lib/services/staffing-service.js → signup(), resign(), syncFromSSI(), etc.
```

**Benefit:** Route files become short dispatchers. Business logic is independently testable without HTTP mocking.

### 3.3 Migrate Remaining Pages to `useAuthenticatedPage` Hook (LOW PRIORITY)

`useAuthenticatedPage` hook was extracted (v7.4, RFR6) and migrated to `ReportPage`, `SummaryReportPage`, `ManagePage`. Remaining pages with duplicated auth boilerplate: `StaffingPage`, `App.jsx` (scoring).

**Benefit:** Eliminates ~50 lines of boilerplate per migrated page. Session handling changes only need one edit.

### 3.4 Split `App.jsx` and `TabletScoringView.jsx` (MEDIUM PRIORITY)

`ManagePage` sub-components were extracted (v7.4, RFR7): `SquadCard`, `ShooterActions`, `SquadPickerSheet`, `ActionButton`, `SectionHeader` now in `components/manage/`.

Remaining oversized UI files:
- `App.jsx` (792 lines) — entire mobile scoring flow as a single state machine
- `TabletScoringView.jsx` (600 lines) — tablet scoring above 500-line guideline

**Benefit:** Reduces merge conflicts and makes scoring flow phases independently editable.

### 3.5 Remove Deprecated `ssi-client.js` Compat Shim (LOW PRIORITY)

All routes now import from domain-specific modules (v7.4, RFR3 complete). The `lib/ssi-client.js` compat shim (6 lines) remains for any external scripts. Can be safely deleted once no imports reference it.

---

## 4. Test Coverage & Strategy

### 4.1 Current Coverage Assessment

| Area | Coverage | Notes |
|------|----------|-------|
| **Management routes** | ✅ Good | 28 tests covering all 9 endpoints, error paths, edge cases |
| **Registration routes** | ✅ Good | 12 tests covering captcha, validation, happy/error paths |
| **Session store** | ✅ Good | 12 tests for Redis/memory store, TTL, cleanup |
| **Auth middleware** | ✅ Good | 15 tests for V7 auth, scopes, expiry, security |
| **Session security** | ✅ Good | 7 tests for cookie security, CSRF |
| **Session compat** | ✅ Good | 4 tests for backward compatibility |
| **Impersonation** | ✅ Good | 6 tests |
| **SSI core client** | ⚠️ Partial | 2 test files, ~28 tests (cookie parsing + fixture-based scraping) |
| **Scoring routes** | ❌ None | No unit tests |
| **Reports routes** | ❌ None | No unit tests |
| **Staffing routes** | ❌ None | No unit tests (empty `test/staffing/` dir) |
| **Staffing engine** | ❌ None | No unit tests |
| **UI: api.js** | ✅ Good | 22 tests |
| **UI: shared.jsx** | ✅ Good | 19 tests |
| **UI: components** | ⚠️ Partial | 9 tests (basic rendering only) |
| **UI: register-api** | ✅ Good | 10 tests |
| **UI: crypto** | ✅ Good | 4 tests |

**Estimated line coverage:** ~40-50% backend, ~30-40% frontend.

### 4.2 Coverage Gaps (Priority Order)

1. **SSI core client** — The 1 474-line heart of the system now has ~28 fixture-based tests, but GraphQL integration functions remain untested.
2. **Staffing routes + engine** — Route handlers untested. Engine logic untested.
3. **Scoring routes** — No route-level tests (service layer has 12 unit tests).
4. **Reports routes** — No tests at all.
5. **Auth-v7 routes** — No route-level tests.

### 4.3 Test Strategy Recommendations

#### Keep Test Runs Fast (<60 seconds)

Current: 413 tests in ~35 s. This is healthy. To maintain this as coverage grows:

- **Unit tests for SSI client functions:** Mock `fetch` at the function level, not at the HTTP layer. Test HTML parsing with fixture files (saved SSI HTML snapshots). These run in <1 ms each.
- **Route tests:** Continue the current pattern of mocking SSI client functions. Keep route tests focused on HTTP contract (status codes, response shapes, validation).
- **Avoid integration/E2E in the main suite:** Keep `proxy.test.js` and `session-timeout.test.js` excluded from `vitest run`. Run them manually or in a separate CI step.

#### Fixture-Based SSI Client Testing

```
test/fixtures/
  ├── sessions.js              # (existing)
  ├── ssi-html/
  │   ├── participants-page.html    # saved SSI participants page
  │   ├── search-results.html       # saved search-and-add results
  │   ├── scoring-page.html         # saved scoring form
  │   └── squad-edit-page.html      # saved squad edit form
```

Test SSI parsing functions against real HTML snapshots. When SSI changes their HTML, update the fixture and fix the parser — the test catches the regression immediately.

#### Test Pyramid Target

| Layer | Current | Target | Notes |
|-------|--------:|-------:|-------|
| Unit (SSI client, helpers, engine) | ~60 | ~80 | Good progress, GraphQL functions still untested |
| Route/API (HTTP contract) | ~100 | ~160 | Add scoring, reports, staffing, auth |
| UI unit (hooks, utils, api) | ~100 | ~110 | Good coverage |
| UI component (render, interaction) | ~33 | ~50 | Add key user flows |
| Integration (live SSI) | ~2 | ~5 | Keep manual/separate |
| **Total** | **~295** | **~405** | |

**Estimated runtime at target:** ~45-50 s (still under 1 minute).

### 4.4 Time-Dependent Test Fragility

The UI test suite has a failing test (`shared.test.js:379`) that checks `isToday('2026-02-14T23:00:00Z')`. This is a **time-zone-sensitive test** that breaks depending on when/where it runs.

**Fix:** Use `vi.useFakeTimers()` to pin the date in time-dependent tests. Never assert against hardcoded dates without controlling the clock.

---

## 5. Agentic Guidelines Additions

The following rules should be added to `AGENTS.md` and `.github/copilot-instructions.md`:

### 5.1 File Size Limits

```markdown
## File Size Discipline

- **Hard limit:** No source file should exceed 500 lines. If a file approaches this limit,
  split it before adding more code.
- **Soft target:** Aim for <300 lines per file.
- **Route files:** Each route file should contain only HTTP handler logic (validation,
  response formatting). Extract business logic into `lib/services/` or `lib/` modules.
- **UI components:** Each component file should contain at most one exported component
  and its tightly-coupled helpers. Extract sub-components into separate files when they
  exceed ~100 lines.
```

### 5.2 SSI Client Module Boundaries

```markdown
## SSI Client Architecture

- The SSI client library (`lib/ssi-core/`) is split by domain:
  `graphql.js`, `scoring.js`, `participants.js`, `management.js`, `http-helpers.js`.
- New SSI integration functions go into the appropriate domain module.
- Route files should import from the specific domain module, not from the barrel
  `index.js`, to keep dependency graphs narrow.
- The backward-compat shim `lib/ssi-client.js` is deprecated. Do not add new imports
  from it.
```

### 5.3 Test Requirements for Changes

```markdown
## Test Requirements

- **New endpoints:** Must include route-level tests (HTTP contract: status codes,
  response shape, validation errors, auth checks).
- **New SSI client functions:** Must include unit tests with HTML fixture files
  for any scraping logic.
- **Bug fixes:** Must include a regression test that fails without the fix.
- **Refactors:** Must not reduce test count. Run `npm test` in both `scoring-proxy/`
  and `scoring-ui/` before committing.
- **Time-dependent tests:** Must use `vi.useFakeTimers()` to pin the clock.
  Never hardcode dates that will expire.
```

### 5.4 Merge Conflict Prevention

```markdown
## Merge Conflict Prevention

- Before starting work, check if the target files are being modified in other
  active branches. Prefer working in files that are not concurrently edited.
- When adding a new endpoint, create a new route file or service module rather
  than appending to an existing large route file.
- When adding SSI integration, add to the appropriate domain module in
  `lib/ssi-core/`, not to the monolithic `client.js`.
- Keep commits small and focused. One logical change per commit.
```

### 5.5 UI Component Guidelines

```markdown
## UI Component Guidelines

- Use the `useAuthenticatedPage` hook for pages that require login.
  Do not duplicate auth/session state boilerplate.
- Extract sub-components when they exceed ~100 lines or when they have
  independent state.
- Shared UI primitives go in `components/shared.jsx`. Page-specific helpers
  stay in the page's directory.
```

---

## 6. Suggested Refactoring Roadmap

| Phase | Work | Status | Effort | Impact |
|-------|------|--------|--------|--------|
| ~~Phase 1~~ | ~~Split `ssi-core/client.js` into domain re-export shims~~ | ✅ v7.4 (RFR1) | — | — |
| ~~Phase 2~~ | ~~Add SSI client unit tests with HTML fixtures~~ | ✅ v7.4 (RFR2) | — | — |
| ~~Phase 3~~ | ~~Extract management route logic into `cup-manage.js`~~ | ✅ v7.4 (RFR4) | — | — |
| ~~Phase 4~~ | ~~Extract `useAuthenticatedPage` hook, split ManagePage~~ | ✅ v7.4 (RFR6-7) | — | — |
| **Phase 5** | Move actual code from `client.js` into domain modules | Pending | 3-4 h | High — eliminates #1 conflict hotspot |
| **Phase 6** | Add missing route tests (scoring, reports, staffing, auth) | Pending | 3-4 h | Medium — closes coverage gaps |
| **Phase 7** | Continue service layer extraction (staffing, registration) | Pending | 2-3 h | Medium — reduces route file size |
| **Phase 8** | Split `App.jsx` and `TabletScoringView.jsx` | Pending | 2-3 h | Medium — reduces UI merge conflicts |
| **Phase 9** | Fix time-dependent UI test | Pending | 0.5 h | Low — prevents CI flakiness |

**Completed:** Phases 1-4 (~10 h of original plan).
**Remaining estimated effort:** ~12 hours across 5 phases.

---

## 7. Summary

**Strengths:**
- Clean dependency injection pattern for routes (stateless factory functions)
- Good test coverage for session management and auth (413 tests, ~35 s)
- Centralized error handling with `AppError` hierarchy and `errorHandler` middleware
- Centralized logging via `LOG_LEVEL` — all routes use `log.*` (no `console.*` in routes)
- API versioning deployed (`/api/v1/` primary, `/api/` legacy with deprecation headers)
- Service layer pattern established (`scoring-service.js`, `cup-manage.js`)
- Well-documented (design docs, debug guides, flow diagrams)

**Key Risks:**
- `ssi-core/client.js` (1 474 lines, 29 functions) — domain shims are re-exports only, actual code not moved
- `App.jsx` (792 lines) and `TabletScoringView.jsx` (600 lines) are UI conflict hotspots
- Staffing, scoring, reports, and auth-v7 routes have zero test coverage
- SSI GraphQL integration functions remain untested (scraping has 28 fixture-based tests)

**Top 3 Actions:**
1. Move actual code from `client.js` into domain modules (Phase 2 of RFR1)
2. Add route tests for scoring, reports, staffing, auth-v7
3. Split `App.jsx` into state-machine phases

---

## Maintenance Review — 2027-01-01

This source review supersedes the older risk/status assertions above where they conflict with the R76 implementation. It is a proposed follow-up plan, not approval to refactor. Dependency remediation alone was implemented: 491 unit tests, 8 mocked browser E2E tests, lint/build, and both full/production npm audits pass.

| Priority | Finding and evidence | Proposed action / acceptance criteria |
|---|---|---|
| High | `routes/scoring.js:265-302` searches all 11 date windows concurrently and converts upstream failures to empty result windows. Annual reports can therefore omit events without warning. | Accept an explicit date range; bound concurrency; report incomplete searches as errors or visible warnings. Add tests for failed windows and year boundaries; measure upstream query duration. |
| High | `routes/reports.js:45-61` fetches full component-match competitor identity fields even when the canonical cup list is populated; approved match-slot counts are still required for `entries` (`routes/reports.js:133-135`). One HTTP request does not guarantee a cheap SSI query. | Fetch cup participants and component metadata with the status data or equivalent aggregates needed to preserve `entries`; fetch full match participant identities only for fallback/detail needs. Add a regression test for nonzero entries with a populated cup list. Record slow-query timings and verify query cost with SSI before adding large nested selections. |
| High | `routes/reports.js:67-70,86-184` mixes email and name identity keys, accepts repeated items without deduplication, and counts standalone events in `cupCount`. No dedicated reporting route tests were found. | Add mocked route contracts for authorization/validation, repeated IDs, empty/missing events, mixed identity availability, and cup-versus-match semantics; then correct counting rules with regression tests before optimizing. |
| Medium | `lib/session/store.js` uses Redis `KEYS` for user sessions/revocation/counts; `lib/device-tokens.js` scans all token records for validation. | Replace blocking enumeration with incremental scans/indexes and direct token lookup, retaining TTL and revocation behavior. Test with a realistic key population. |
| Medium | `lib/session/redis.js:98-144` falls back to process-local storage after initial Redis failure, including in production. | Agree an availability policy: explicit degraded readiness/alerts or fail-closed production startup. Test restart and outage behavior; do not silently change operational policy. |
| Medium | CI audits dependencies but does not publish SBOM artifacts. Backend lockfile CycloneDX export works; frontend lockfile export fails on missing optional Tailwind WASM dependencies. Windows installed-tree export works but excludes noninstalled platforms. | Repair/validate cross-platform lockfile metadata and publish separately labeled runtime/build SBOMs per CI build. Do not mistake a Windows-only installed inventory for the deployed Linux inventory. |
| Low | `connect-redis` and `express-session` are declared dependencies, but the current JavaScript source search found no imports; session persistence uses a custom Redis store. | Confirm scripts/integration usage and remove unused packages only with regression coverage. Review broad existing UI overrides separately rather than weakening them to clear audits. |
| Low | This document still describes the SSI domain split and lint boundaries as unfinished, while R76 marks them implemented; the requirements summary also still lists TD6 as backlog despite its implemented row. | Reconcile historical status against current source/tests and active branches before scheduling duplicate work. Keep the modular monolith; do not split into services without a concrete operational need. |

Suggested sequence: reporting regression tests and correctness, bounded/date-scoped SSI reads, Redis lookup improvements, then SBOM automation and documentation cleanup. No live SSI load tests or production changes were performed.

---

## 8. Target Architecture (v7.5+)

### 8.1 Architectural Vision

**Modular Monolith** - Single deployment with enforced module boundaries. This provides simplicity while enabling future microservice extraction when multi-tenancy is needed.

### 8.2 Module Structure

```
┌─────────────────────────────────────────┐
│           Modular Monolith              │
├─────────────────────────────────────────┤
│ Presentation Layer                      │
│ ├── React components (feature modules)  │
│ └── Shared UI library                   │
├─────────────────────────────────────────┤
│ Application Layer                       │
│ ├── Routes (thin dispatchers)           │
│ ├── Services (business logic)           │
│ └── Error handling middleware           │
├─────────────────────────────────────────┤
│ Domain Layer                            │
│ ├── SSI Core (split by domain)          │
│ │   ├── graphql.js                      │
│ │   ├── scoring.js                      │
│ │   ├── participants.js                 │
│ │   ├── management.js                   │
│ │   └── http-helpers.js                 │
│ └── Domain services                     │
├─────────────────────────────────────────┤
│ Infrastructure Layer                    │
│ ├── Session store (Memory/Redis)        │
│ ├── Logger                              │
│ └── Error classes                       │
└─────────────────────────────────────────┘
```

### 8.3 Module Boundaries

#### Import Hierarchy (Enforced by ESLint)
```javascript
1. Routes may import: 
   - Their domain module from ssi-core/
   - Their service module from lib/services/
   - Shared utilities (logger, errors)

2. Services may import:
   - Their domain module from ssi-core/
   - Other services (if absolutely necessary)
   - Shared utilities

3. Domain modules (ssi-core/) may import:
   - http-helpers.js
   - Nothing else from outside ssi-core/

4. UI Components may import:
   - Their feature's hooks/components
   - Shared UI components
   - API client (api.js)
```

#### Anti-Patterns (Forbidden)
```javascript
// Forbidden - creates hidden coupling
import * from '../lib/ssi-core/'

// Forbidden - cross-domain imports
import { ssiGetScoringPage } from '../lib/ssi-core/participants.js'

// Allowed - domain-specific import
import { ssiGetScoringPage } from '../lib/ssi-core/scoring.js'
```

### 8.4 API Versioning Strategy

- **Current**: `/api/v1/` for all endpoints
- **Future**: `/api/v2/{discipline}/` for discipline-specific APIs
- **Backward compatibility**: Maintained during transition periods

### 8.5 Error Handling Pattern

Centralized error handling with:
- Custom error classes (`AppError`, `ValidationError`, etc.)
- Error middleware for consistent responses
- Operational vs programming error distinction
- Request context enhancement (userId, requestId)

### 8.6 Service Layer Pattern

Routes become thin dispatchers:
```javascript
// Route - thin dispatcher
app.get('/api/cups', requireAuth('scoring'), asyncHandler(async (req, res) => {
  const cups = await scoringService.searchCups(...)
  res.json({ cups })
}))

// Service - pure business logic
async function searchCups(search, session, graphqlWithRefresh) {
  // Business logic here
}
```

### 8.7 Migration Status

| Component | Status | Notes |
|-----------|--------|-------|
| SSI Core Domain Split | Partial (v7.4) | 5 re-export shims created; actual code still in `client.js` |
| Service Layer | In Progress (v7.5) | `scoring-service.js` + `cup-manage.js` done |
| Error Handling | Complete (v7.5) | Centralized middleware, all routes use `next(error)` |
| API Versioning | Complete (v7.5) | `/api/v1/` paths active, legacy aliases with deprecation |
| Route Logging | Complete (v7.5) | All routes use `log.*` instead of `console.*` |
| Module Boundaries | Partial (v7.5) | Domain imports enforced; ESLint rules not yet configured |
| UI Module Split | Partial (v7.4) | `ManagePage` sub-components + `useAuthenticatedPage` hook |
| UI Hooks | Complete (v7.4) | `useAuthenticatedPage`, `useRememberMe` extracted |

### 8.8 Future Considerations

1. **Move SSI client code** into domain modules (Phase 2 of RFR1 — code movement, not just re-exports)
2. **ESLint module boundary rules** — currently aspirational, not enforced
3. **Split `App.jsx`** (792 lines) — extract state machine phases into sub-components
4. **Multi-tenancy**: When needed, extract modules to microservices
5. **Background Jobs**: Queue system for async operations
6. **Discipline APIs**: Version 2 with discipline-specific paths
