# Release Notes

> **Version numbering**: Release numbers align with `requirements.md` release definitions.
> Git tags may differ for historical reasons (see version mapping at the bottom).

---

## Release 7.6 — Dependency Maintenance Follow-up (2027-01-01)

### Overview

R76 maintenance: resolve current npm audit findings using compatible lockfile updates. Ready locally; not committed or deployed.

### New Features

- No application features or refactoring; existing manifests, security overrides, and CI audit gates are unchanged.

### Bug Fixes

- Backend: cross-spawn 7.1.2, js-yaml 4.3.3, and transitive Vite 8.4.6, including required build-tool transitive updates.
- Frontend: Vite 7.3.8, cross-spawn 7.1.2, js-yaml 4.3.3, parse5 8.1.1, semver 6.3.2/7.8.6, minimatch 11.0.26 and helper 1.1.13, plus required transitive updates.
- Resolution cutoffs: December 25 for the initial audit fixes; December 26 for the December 25 minimatch security fixes (an explicit exception to the seven-day preference).

### Requirements Met

- R76 dependency maintenance validation recorded in `docs/requirements/requirements.md`; no broader technical-debt refactors claimed complete.

### Test Status

- Backend: 263 tests pass; frontend: 228 tests pass; mocked Playwright E2E: 8 tests pass.
- Both linters and frontend production build pass. Existing mixed static/dynamic API import warning remains.
- Full and production-only npm audits: zero known vulnerabilities in both projects.
- CycloneDX 1.5 generated and parsed in memory: backend lockfile 270 components; frontend Windows installed tree 291 components. No SBOM artifacts are committed.
- Frontend lockfile-only SBOM generation fails on missing optional Tailwind WASM dependencies; full cross-platform SBOM generation remains follow-up work.

---

## Release 7.9.2 — SSI CSRF Compatibility Hotfix (2026-09-11)

**Requirements:** GQL-HF7 — Implemented/Ready; not yet deployed.

### Overview

Follow-up in the existing Release 7.9.2 Cup management hotfix stream. SSI now issues CSRF cookies; participant-search POSTs omitted the corresponding request token and were rejected with HTTP 403. This fixes the shared path used by public registration, Add to Cup, and squad assignment.

### New Features

- No new application features or architecture changes. Security dependency updates were approved to unblock the existing CI audit gate.

### Bug Fixes

- Send `X-CSRFToken` with participant search, confirmation, trainer registration, staff-removal participant lookup, and squad/status form submissions.
- Update vulnerable dependency lockfile entries using a September 4 release cutoff; pin `sharp` to patched `0.35.4` (published August 26). No audit thresholds, security policies, or CI checks were relaxed.
- Obtain a CSRF cookie from the search page when an older session has none; reject unsuccessful preflight responses before posting.
- Carry updated response cookies through registration and edit flows using local copies, preserving shared session state and existing form fields.
- Retain compatibility with SSI responses that do not issue CSRF cookies. Failed POSTs are not automatically retried.

### Requirements Met

- **GQL-HF7:** SSI participant CSRF compatibility, covered by mocked HTTP and HTML-fixture regressions.

### Test Status

- Backend: **239 passing**, including **12 CSRF regression tests** (the initial 9 failures plus 2 staff-removal failures were reproduced before their respective fixes).
- Frontend: **193 passing** with `npm test -- --silent --maxWorkers=1 --pool=threads`; fork-worker startup timed out locally even with a single worker.
- Dependency audits: **0 vulnerabilities** in both UI and backend after updates.
- Sharp compatibility: SVG-to-PNG conversion at 180, 192, and 512 pixels passed an in-memory smoke test.
- Frontend production build: **passed**; existing mixed static/dynamic import warning remains.
- Live SSI registration: **not executed**; production data was not modified. Deployment verification remains required.

---

## Release 7.6.1 — Compliance & Code Quality Hardening (2026-05-10 / 2026-10-24)

**Requirements:** R76-COM2 ✅, R76-LOG1 ✅

### Overview

Compliance and code quality hardening release to remove paid-status bookkeeping controls from Kupittaa Cup management tooling, complete middleware structured logging discipline (`R76-LOG1`), align `staffing-api.js` to `/api/v1/staffing`, resolve all 92 frontend ESLint errors/warnings, and synchronize repository documentation and technical debt backlog (`R76-TD1`–`R76-TD5`).

### New Features

- **Paid-toggle feature flag scaffold**: Backend now reads `FEATURE_PAID_TOGGLE_ENABLED` (default `false`) and exposes feature state for management consumers.
- **Server-side paid toggle guard**: `POST /api/v1/manage/cup/:id/toggle-paid` now returns `403` when paid toggle is disabled.
- **Response hardening for paid visibility**: Management cup payload masks paid status when the feature flag is off.

### Bug Fixes

- **Middleware logging discipline (`R76-LOG1`)**: Replaced remaining `console.warn` / `console.error` calls in `scoring-proxy/middleware/auth-v7.js` with structured `log.warn` / `log.error`.
- **Session-expired banner restoration**: Rendered the `sessionExpiredMessage` warning banner on login screens in `ManagePage.jsx`, `ReportPage.jsx`, and `SummaryReportPage.jsx`.
- **Versioned staffing API path (`ARCH2`)**: Updated `scoring-ui/src/staffing-api.js` base path from `/api/staffing` to `/api/v1/staffing`.
- **Frontend ESLint & i18n cleanup**: Removed duplicate `saveFailed` keys in `scoring-ui/src/i18n.js`, fixed React 19 hook/purity violations across `CupList` and `RegisterPage`, and configured Vite/Node test globals in `scoring-ui/eslint.config.js` (92 problems → 0).
- **Dead UI paths removed**: Removed paid toggle action plumbing from management UI components, avoiding hidden but still-callable client paths.
- **Unused API client cleanup**: Removed `manageTogglePaid` client helper from frontend API layer.
- **Unused translation cleanup**: Removed obsolete paid/unpaid management i18n keys after UI removal.

### Requirements Met

- **R76-COM2:** Paid tracking is disabled in management tooling, with no paid toggle controls in UI and backend writes blocked by default.
- **R76-LOG1:** Auth middleware uses structured logger across all warning and error paths.

### Test Status

| Suite | Passing | Notes |
|-------|--------:|-------|
| Backend (scoring-proxy) | 239 | Full suite green, 0 npm audit vulnerabilities |
| Frontend (scoring-ui) | 212 | Full suite green, 0 ESLint errors/warnings, production build passes |

---

## Release 7.9.1 — GraphQL Upstream Reliability Hotfix (2026-05-08)

**Requirements:** GQL-HF1 ✅, GQL-HF2 ✅, GQL-HF3 ✅

### Overview

Hotfix release focused on production resilience for transient SSI GraphQL outages. The proxy now retries short-lived upstream failures, records actionable diagnostics for incident triage, and returns a clean availability response to UI clients.

### New Features

- **Transient retry with jitter**: `ssiGraphQL` retries transient upstream failures (`HTTP 502/503/504`) and network-style `fetch failed` errors with bounded jittered backoff.
- **Configurable retry cap**: Retry behavior can be tuned with `SSI_GRAPHQL_MAX_RETRIES` (clamped to 0–2, default 2).
- **Upstream diagnostics capture**: Retry/final-failure logs include attempt metadata, selected upstream headers, and a response body snippet.

### Bug Fixes

- **Cleaner availability handling**: Transient upstream failures are now mapped to HTTP `503` with user-safe payload (`UPSTREAM_UNAVAILABLE`) instead of surfacing as generic auth/internal failures.
- **Auth endpoint consistency**: `/api/v1/auth/login` and `/api/v1/auth/token-login` now return consistent `503` responses for transient upstream SSI incidents.

### Requirements Met

- **GQL-HF1:** GraphQL transient retry hardening implemented with jittered backoff.
- **GQL-HF2:** Upstream diagnostics logging (headers + body snippet) implemented for incident analysis.
- **GQL-HF3:** UI-facing upstream availability mapping implemented with standardized `503`/`UPSTREAM_UNAVAILABLE` responses.

### Test Status

| Suite | Passing | Notes |
|-------|--------:|-------|
| Backend (scoring-proxy) | 215 | Full suite green after hardening + new regression tests |

---

## Release 7.9.2 — Cup Competitor Count Hotfix (2026-05-08)

**Requirements:** GQL-HF4 ✅

### Overview

Hotfix release focused on restoring accurate cup competitor counts across registration and management UIs. Count badges now use CUP-level approved competitor data and no longer collapse to `0/max` when squad competitor payloads are sparse.

### New Features

- **CUP-level count source**: Registered competitor totals now prefer CUP-level competitor collection (`event.competitors`) with approved-status filtering (`a` / `approved`).
- **Fallback compatibility path**: Match-squad competitor counting remains as fallback to preserve behavior when CUP-level list is unavailable.
- **UI count mapping hardening**: Shared cup list rendering now accepts alternate count field names and numeric-string payloads, keeping badges visible across views.

### Bug Fixes

- **Missing/zero competitor badges fixed**: Registration and management cup lists no longer rely solely on first-match squads, which could be empty and produce false zero counts.
- **Count consistency across endpoints**: `/api/register/cups`, `/api/register/cup/:id`, and `/api/manage/cups` now use aligned counting rules.

### Requirements Met

- **GQL-HF4:** Cup competitor count source hardened to CUP-level approved competitors with fallback path, restoring accurate UI count display.

### Test Status

| Suite | Passing | Notes |
|-------|--------:|-------|
| Backend (scoring-proxy) | 60 | Targeted suites green: `cup-manage`, `management`, `registration` |
| Frontend (scoring-ui) | 27 | `components.test.jsx` green including new `CupList` count regression |

---

## Release 7.7 — QR Code Login for Scoring (2026-03-20)

**Requirements:** QR1–QR6 ✅ (all implemented)

### Overview

Adds QR code-based device token login for scoring devices (tablets, smartphones) at the shooting range. Eliminates manual credential entry on shared devices. Tokens are created and managed on the `#/manage` page, scoped to scoring only.

### New Features

- **Device token model** (`lib/device-tokens.js`): Server-side tokens stored in Redis with AES-256-GCM encryption of SSI credentials. SHA-256 token hash with timing-safe comparison. Configurable TTL (1–30 days, default 5). Encrypted raw token stored for QR code regeneration from any device.
- **Token CRUD API** (`routes/auth-v7.js`): Create, list (with raw tokens for QR), and revoke device tokens. Manage scope required. Rate-limited.
- **Token login endpoint** (`POST /auth/token-login`): Validates token, decrypts SSI credentials, authenticates with SSI, creates scoring session. No prior session required.
- **QR code management UI** (`DeviceTokens.jsx`): Dual QR codes per token — 📱 mobile (`#/scoring`) and 📋 tablet (`#/scoring-tablet`). Printable layout. Device-independent (QR codes generated from server-stored encrypted tokens).
- **Scoring app auto-login** (`App.jsx`, `TabletApp.jsx`): Detects `?token=` in URL hash, auto-authenticates via `tokenLogin()` API. Hash-based router updated to strip query params for route matching.

### Security

- AES-256-GCM encryption at rest (credentials + raw token)
- Timing-safe token hash comparison (`crypto.timingSafeEqual`)
- Scope locked to scoring — no manage/admin access via QR tokens
- Token TTL validated (1–30 days)
- XSS protection in print window (`escapeHtml`)
- Credential leak (`e2e/.env`) found and scrubbed from git history
- `.gitignore` broadened to global `.env`
- Copilot code review: 7 of 21 findings fixed (encryption key source, TTL validation, timing-safe compare, error status codes, date formatting, popup null check, XSS)
- All npm vulnerabilities fixed: scoring-proxy 0, scoring-ui 0

### Release 7.7.1 — Management Page Hotfix (2026-03-21)

- **Cup list visibility**: QR token cards (~600px) were rendered above cup list, pushing it below the fold. Moved DeviceTokens below CupList.
- **Cup auto-restore on login**: localStorage manage state not cleared on logout — next login skipped cup selection. Now cleared on logout/session expiry.
- **Same-day cup filtering**: `filterManageableCups` compared `ends` (midnight UTC) against current time — cups disappeared by afternoon. Added 24h management grace period after `ends`.
- **Squad move audit logging**: `assign-squad` and `fix-squad` routes had only debug-level logging (suppressed at `LOG_LEVEL=info` in production). Added info-level audit trail: user, shooter, target squad, per-match results, outcome summary.

### Test Status

| Suite | Passing | Notes |
|-------|--------:|-------|
| Backend (scoring-proxy) | 211 | All green including updated cup-manage and management tests |
| Frontend (scoring-ui) | — | Build passes, no regression |

---

## Release 7.5 — Architecture V2 Foundation (2026-02-23)

**Requirements:** ARCH1 ✅, ARCH2 ✅, ARCH5 ✅, ARCH3–ARCH4 📋

### Overview

Architecture V2 foundation release. Standardizes API versioning, centralizes error handling across all routes, enforces logging discipline, and documents architecture patterns and guidelines for positive evolution.

### New Features

- **Versioned API structure enabled:** Feature routers are mounted under `/api/v1/*` as the primary path.
- **Legacy alias compatibility:** Temporary `/api/*` aliases remain available and now return deprecation guidance headers for migration.
- **Scoring router wiring fixed:** Scoring routes are mounted in the server routing graph (previously imported but not mounted).
- **Frontend registration client aligned:** Registration client now calls versioned `/api/v1/register/*` endpoints.
- **Architecture guidelines documented:** AGENTS.md and copilot-instructions.md now include comprehensive architecture integrity guidelines: module boundaries, error handling patterns, logging discipline, router factory pattern, test requirements, and merge conflict prevention.

### Bug Fixes

- **Centralized error flow adoption:** All 7 remaining `res.status(500).json()` calls in `registration.js` (3), `management.js` (3), and `auth-v7.js` (1) replaced with `next(internalError(...))` flowing through centralized error middleware.
- **Logging discipline enforced:** All 50 `console.error/warn/log` calls across route files (`management.js`, `staffing.js`, `registration.js`, `reports.js`, `auth-v7.js`) replaced with `log.error/warn/debug` to respect `LOG_LEVEL` control.
- **Router factory safety:** Route modules were refactored to stateless router factory pattern to prevent accidental handler duplication from shared router instances.
- **Test alignment updates:** API client and backend tests were updated for versioned paths and middleware-driven error responses.

### Documentation Updates

- **architecture-review.md:** Updated with current line counts, test counts (413 total), accurate coupling diagram, migration status, and refactoring roadmap reflecting completed v7.4 work.
- **AGENTS.md / copilot-instructions.md:** Repository structure updated to reflect all route files, middleware, lib subdirectories, services, ssi-core domain modules, session management, and error classes. Key Files table updated with current file paths. Added sections: Error Handling, Logging Discipline, Router Factory Pattern, Test Requirements, Merge Conflict Prevention.
- **requirements.md:** ARCH5 marked as implemented; summary counts updated.

### Requirements Met

- **ARCH1:** Centralized error handling pattern consistently adopted across all route modules — zero `res.status(500).json()` calls remain in routes.
- **ARCH2:** `/api/v1` is now the canonical API base path, with backward-compatible `/api` aliases and deprecation headers.
- **ARCH5:** Architecture documentation updated with modular monolith patterns, module boundaries, migration progress, and explicit import rules/anti-patterns in AGENTS.md and copilot-instructions.md.

### Test Status

| Suite | Passing | Notes |
|-------|--------:|-------|
| Backend (scoring-proxy) | 223 | Full suite green after error-flow and logging hardening |
| Frontend (scoring-ui) | 190 | Full suite green with versioned registration API paths |

---

## Release 7.4.1 — Authentication UX Hardening (2026-02-22)

**Requirements:** AUTH-UX1–AUTH-UX5 ✅

### Overview

Patch release focused on authentication experience and architecture consistency. Reload now restores protected feature state behind a neutral restoring gate instead of visibly flashing the login screen.

### New Features

- **Auth Bootstrap + Auth Gate (default pattern):** Protected feature entry now starts in a temporary `restoring` state, checks `/api/auth/status`, and then restores previous feature state or routes to login.
- **Documentation baseline updated:** `session-handling.md` now defines this as the default startup pattern for all protected domains (`scoring`, `manage`, `reporting`).
- **Architecture cross-reference added:** `scoring-architecture.md` links to the canonical session-handling implementation section.
- **UAT guide added:** New short authentication UAT plan with practical use cases for login, reload, expiry, scope mismatch, and restoration.

### Bug Fixes

- **Login flash on reload removed (mobile + tablet scoring):** Apps no longer initialize directly to login during bootstrap when a valid session exists.
- **Fallback behavior clarified:** If session status check fails or scope does not match, app now transitions cleanly to login after bootstrap.

### Requirements Met

- **AUTH-UX1:** Protected features use mount-time auth bootstrap (`/api/auth/status`) before deciding login vs restore.
- **AUTH-UX2:** Protected features render a neutral `restoring` gate while bootstrap is in progress.
- **AUTH-UX3:** Existing session status is restored without auto-login (`/api/auth/login` is never called on mount).
- **AUTH-UX4:** Architecture docs define the pattern as default across protected domains.
- **AUTH-UX5:** Authentication UAT plan exists in the implementation docs.

### Test Status

| Suite | Passing | Notes |
|-------|--------:|-------|
| Frontend (scoring-ui) | 190 | Full suite green after auth-gate updates |
| UAT (manual) | Completed | Reload/session/authentication scenarios reported OK |

### Manage refresh follow-up (2026-09-11, PR #167)

This is a follow-up to existing requirements AUTH-UX1–AUTH-UX3, not a second release definition.

#### Overview

Browser refresh on Manage previously reset its local authentication state to login without checking the still-valid server session. Manage now verifies the existing session before choosing the Cup list or explicit login.

#### New Features

- Manage-only session-check loading screen and retry action for temporary verification failures.

#### Bug Fixes

- Restore authenticated `manage` sessions to a freshly loaded Cup list without creating another session or briefly showing login.
- Require explicit login for missing sessions and non-Manage scopes; do not reuse a scoring session as a Manage session.
- Keep network, HTTP, and malformed-response failures in a retryable state rather than incorrectly declaring logout.
- Cancel in-flight checks on unmount and preserve explicit login, logout, and subsequent session-expiry behavior.

#### Requirements Met

- **AUTH-UX1:** Manage checks the existing session on entry/refresh.
- **AUTH-UX2:** Manage waits behind a loading screen until verification finishes.
- **AUTH-UX3:** Refresh does not call login or logout.
- Scoring login/session code, shared auth API helpers, remember-me behavior, and backend session handling are unchanged. Other shared-hook consumers retain their existing default behavior.

#### Test Status

- Frontend: **212 tests passing**, including **19 new Manage regressions** and unchanged scoring reload/tablet persistence tests.
- Before the fix: **15 of the 19 new regressions failed**.
- Frontend production build and targeted lint: **passed**. Existing mixed static/dynamic API import build warning remains.
- Diff boundary check: no changes to mobile/tablet scoring entry points, auth API helpers, LoginScreen, remember-me hook, or backend code.
- Preview testing: **confirmed passing by the user** before merge. Deployment status is tracked in PR #167.

---

## Release 8.0 — Tablet Scoring UI (2026-02-20)

**Git tag:** `v7.0.0` → HEAD | **Requirements:** TS1–TS12 ✅

### Overview

Tablet scoring UI for range officers — enter competition scores on a tablet or desktop during Kupittaa CUP events. Includes session reliability fixes that benefit all scoring modes.

### Tablet Branch Dependency Security Follow-up (2026-11-21)

- **Overview:** Resolve dependency audit findings alongside tablet fullscreen work (TS16).
- **New features:** None; the existing manually registered service worker and installation manifest are unchanged.
- **Security fixes:** Remove unused `vite-plugin-pwa` and its vulnerable Workbox/`glob` dependency chain (`GHSA-3g3m-2fjr-6pw4`). Update the remaining ESLint `minimatch` dependency from `10.2.4` to `11.0.8` (`GHSA-g3hv-75wg-m249`), published November 11; package-manager resolution used a November 14 cutoff. Existing dependency overrides and CI audit thresholds are unchanged.
- **Requirements met:** TS16 — Implemented/Ready (not yet deployed).
- **Test status:** Frontend audit reduced from four moderate findings to zero; backend audit also reports zero. All 228 frontend and 263 backend tests pass. Full frontend lint, production build, lockfile consistency (`npm ci --dry-run --ignore-scripts`), and diff checks pass. Existing mixed API import build warning remains.

### Tablet Fullscreen Follow-up (2026-11-21)

- **Overview:** Recover tablet screen space without depending on Edge toolbar auto-hide.
- **New features:** Request document fullscreen directly on squad selection; provide a compact, accessible fullscreen toggle in the existing header. Browser exits update the control without forced reentry. Restored sessions can use the toggle without changing scores.
- **Bug fixes:** Fit the scoring shell to dynamic viewport height, with a `100vh` fallback, so browser toolbar changes do not leave the shell sized to the wrong viewport.
- **Compatibility:** Unsupported or denied fullscreen requests do not interrupt scoring. Automatic restoration and QR login do not attempt gesture-free fullscreen. Shared PWA display mode and orientation remain unchanged; a dedicated tablet installation is a follow-up.
- **Requirements met:** TS15 — Implemented/Ready (not yet deployed).
- **Test status:** All 228 frontend tests pass, including seven new fullscreen API, control, and squad-entry regressions. Production build and targeted ESLint pass; existing mixed API import build warning remains. Physical Lenovo tablet / Edge testing remains required for lock/unlock, app switching, rotation, browser Back, and actual toolbar visibility.

### Competitor Visibility Follow-up (2026-11-21)

- **Overview:** Make the currently scored competitor easier to identify on tablets in poor lighting.
- **New feature:** Show the current competitor name immediately to the right of “Tuloskortti”; long names truncate on the same line with the full name available as a title.
- **Bug fix:** Replace the pale selected-row highlight with dark blue and white text for the name, division, points, shot count, and drag handle. Keep the selected-row contrast when a reorder drop target is highlighted.
- **Layout:** Existing header padding, font size, row dimensions, panel widths, and viewport sizing remain unchanged.
- **Requirement:** TS14 — Implemented/Ready (not yet deployed).
- **Test status:** All 221 frontend tests pass, including three competitor-visibility regressions; the two original failures were reproduced before fixing the UI. Production build and targeted ESLint pass. Existing mixed static/dynamic API import build warning remains. Physical Android tablet / poor-lighting acceptance check remains manual.

### New: Tablet Scoring (`#/scoring-tablet`)

- **3-column layout**: Shooter list (left), score card (center), number pad (right) — optimized for landscape tablets
- **Score card**: 5×6 grid (5 shots × 6 series) that scales dynamically to fit the screen without scrolling
- **Number pad**: Tap zone buttons (X, 10–1, M) to add scores to the first available series
- **Double-tap delete**: Double-tap any score on the card to remove it
- **Auto-save on switch**: Scores are automatically saved to SSI when switching between shooters
- **Persistent shooter order**: Reorder shooters once (▲/▼ buttons) and the order persists across all squads and matches within the same cup
- **Read-only mode**: Completed matches (status `cp`) are displayed but cannot be edited
- **Real user name**: Fetches and displays the scorer's full name from SSI (non-blocking)
- **Breadcrumb navigation**: Cup › Match › Squad with back-navigation at each level
- **Remember me**: Encrypted credential storage with auto-login (shared with mobile scoring)

### New: Frontend Logging Utility

- **`log.js`**: localStorage-gated debug logging — silent in production, enable with `localStorage.setItem('LOG_LEVEL', 'debug')`
- All 22 debug `console.log` calls across 5 UI files converted to `log.debug`/`log.warn`
- Mirrors the backend `LOG_LEVEL` pattern for consistent debugging

### Bug Fix: SSI JWT Token Refresh

- **Root cause**: The SSI GraphQL `refresh_token` mutation requires `revoke_refresh_token: Boolean!` but we weren't providing it
- **Symptom**: Every ~14 minutes the JWT expired, refresh failed, and the system fell back to a full re-login — causing brief interruptions during scoring
- **Fix**: Added the required parameter. JWT now refreshes silently in the background
- **Impact**: All scoring sessions (mobile + tablet) now run uninterrupted for the full cup duration (typically 9:20–12:00, ~2.5 hours)

### Bug Fix: Blank Tablet Scoring Page (R80 Hotfix)

- **Root cause**: `setSelectedScoreIndex(null)` called in `TabletScoringView` but the state variable was removed during score interaction simplification — caused `ReferenceError` on mount
- **Symptom**: Blank page after login when stale localStorage restored the scoring view
- **Fix**: Removed leftover `setSelectedScoreIndex(null)` calls, added `ErrorBoundary` to `main.jsx`, fixed `LoginScreen` props in `TabletApp`, added defensive `restoreNavState`

### Hotfix: Tablet Session Stability & Score Preservation (TS10–TS12)

- **Root cause #1 (forced re-login):** auth middleware validated user SSI JWT expiry before any refresh attempt, so ~15 minute JWT rollover returned 401 during active scoring requests
- **Root cause #2 (score loss):** tablet scoring mount logic always replaced restored local `ssi_scores` with SSI baseline data, which dropped unsaved local edits after re-login/remount
- **Fix (backend):**
  - `requireAuthV7` now attempts user token refresh before rejecting expired token requests
  - `server.js` now wires `req._ssiRefreshUserToken` and `req._ssiRefreshAdminToken` hooks for all protected routes
- **Fix (frontend):** `TabletScoringView` now preserves restored local scores and only initializes from SSI when local score state is empty
- **Miss score impact:** `M` values were not a parsing/mapping bug — they were overwritten with other unsaved local edits. Preserving local state fixes this symptom too

### Regression Test Coverage Added

- **Backend:** auth middleware tests now cover
  - expired token + refresh callback succeeds (session continues)
  - expired token + refresh callback fails (401)
  - simulated ~3 hour active scoring flow with repeated refresh cycles
- **Frontend:** new tablet session persistence tests cover
  - restored local scores are not overwritten by SSI on mount
  - SSI bootstrap still works when no local scores exist
  - simulated 3-hour remount/re-login flow keeps local miss scores (`M`)

### Accessibility (WCAG 2.1 AA)

- `role="listbox"` / `role="option"` on shooter list with `aria-selected`
- `aria-label` on all interactive buttons (score pad, score card, breadcrumbs, save)
- `aria-live="polite"` region announces save status to screen readers
- Keyboard support: Enter/Space to select shooters, Tab navigation
- Visible focus indicators on breadcrumb buttons
- Accessible reorder buttons (▲/▼) replacing HTML5 drag-and-drop

### Other Improvements

- **Translation fixes**: Tulosrata → Tuloskortti, Sarake → Sarja, Score Track → Score Card
- **Touch targets**: Score card buttons meet 56px minimum (TS6 requirement)
- **`/me` endpoint**: Removed PII debug logging
- **Test fix**: Timezone-dependent `isToday` assertion now works in all timezones

### Test Status

| Suite | Passing | Notes |
|-------|--------:|-------|
| Backend (scoring-proxy) | 137 | All green |
| Frontend (scoring-ui) | 163 | All green |

---

## Release 7.2 — Kupittaa Cup Management (2026-02-18)

**Requirements:** CUP1 📋, CUP2 📋, CUP3 ✅

### New Features

- **Mark Payment Received** (CUP3): Per-competitor paid toggle at the cup level. Solid green button for paid shooters — immediately visible when scanning the list. State stored in SSI via `toggle-paid` endpoint
- **Management site enhancements**: Improved logging architecture, backend logging with `LOG_LEVEL` env var

### Specified (Not Yet Implemented)

- **CUP1**: Move shooter between squads within a match
- **CUP2**: Set shooter as DNS (Did Not Start) at cup + all matches, with undo

---

## Release 7.1 — Management Availability (2026-02-14)

**Requirements:** MGMT1 ✅

### New Features

- **Management Independent of Registration**: Kupittaa Cup Hallinta keeps cups available for management independent of registration status. Management available from registration start date until cup end date (or starts + 24h fallback). Dedicated `/api/manage/cups` endpoint

---

## Release 7.0 — Authentication & Session Handling (2026-02-12)

**Git tag:** `v7.0.0` | **Requirements:** Partial implementation of AUTH/SES/SEC requirements

### Overview

Major infrastructure overhaul replacing in-memory session handling with Redis-backed dual sessions. Includes service rename and EU infrastructure compliance.

### New Features

- **Redis-backed sessions**: `express-session` with `connect-redis` for persistent session storage surviving server restarts
- **Dual-session architecture**: User session + admin SSI delegation with impersonation security
- **Audit logging**: All SSI operations logged with user context, timestamp, and success/failure
- **Proactive admin JWT refresh**: Separate cookie TTL (4h) from JWT TTL (14min)
- **Configurable log verbosity**: `LOG_LEVEL` env var (debug/info/warn/error)
- **Service rename**: `ssi-scoring` → `turres-ssi-tools`
- **UI rename**: "Kupittaa Cup" → "SSI apurit/SSI Helpers"

### Bug Fixes

- Fix StaffingPage 'Remember me' never clearing credentials when unchecked
- Fix squad query using user session instead of admin JWT
- Fix web scraping for squad removal (GraphQL doesn't support it)
- Fix startup race condition: await `initRedis()` before `app.listen`

### Infrastructure

- Redis Key Value added to `render.yaml`
- All services deployed in EU (Frankfurt region)
- Preview environment support via GitHub Actions

---

## Release 6.0 — Match Management & UI Consolidation (2026-02-12)

**Git tag:** `v6.0.0` | **Requirements:** MG1 ✅, MG-ID1–MG-ID5 ✅

### Overview

Match management UI for Kupittaa CUP administration — consolidated squadding overview, shooter identification by email, and management operations.

### New Features

- **Match Management UI** (`#/manage`): Password-protected. Pick an active cup, see consolidated squadding overview — per-squad cross-match table, unsquadded shooters, CUP/match membership mismatches
- **Email-first identification**: Email as primary identifier for all shooter operations. Eliminates ambiguity from SSI wildcard name searches
- **Exact match enforcement**: Operations require explicit participant IDs — no silent fallback to name-based matching
- **Shooter state management**: Approve, remove, and manage pending shooters with proper CUP + match state handling

### SRA Training Staffing (Release 5.0)

- **Staffing system** (`#/staffing`): SRA Training match personnel signup/resign with SSI integration
- **Role-based signup**: Define roles per training type, manage availability
- **SSI sync**: Staffing changes synced to SSI squad assignments
- **Email notifications**: Signup/resign confirmation emails via Resend

### Other Improvements

- Development modularity guidelines and shared component process
- PR preview environments via GitHub Actions
- Remember me hook refactored for role-specific storage

---

## Release 4.0 — Registration Frontend & Scoring Application (2026-02-07)

**Git tag:** `v4.0.0` | **Requirements:** R1–R14 ✅, RSEC1–RSEC11 ✅, S1–S10 ✅, P1–P4 ✅, M1–M3 ✅, B1–B4 ✅, SEC1–SEC10 ✅

### Overview

Registration frontend and scoring application — shooters can self-register for Kupittaa CUP events via a mobile-friendly web form, and range officers score matches on phones/tablets. Both apps share a single backend deployed on Render.

### New: Registration App (`#/register`)

- **Self-service registration**: Shooters register for CUP events without admin intervention
- **Mobile-first wizard**: Captcha → Cup selection → Squad selection → Email → Submit
- **Real-time progress**: NDJSON streaming shows match-by-match registration progress
- **Re-registration**: Returning shooters can change their squad — system is fully idempotent
- **Confirmation email**: HTML email via Resend with match list, squad assignments, and instructions
- **User not found**: Links to SSI signup page when email isn't in the system

### New: Scoring App (`#/scoring`)

- **Touch-optimized scoring**: Zone-tap buttons (X, 10–1, M) for entering scores on the range
- **PWA installable**: Works offline-capable, installable on mobile devices
- **Per-user sessions**: Multi-user JWT + cookie isolation with 8h TTL
- **Remember me**: AES-GCM encrypted credential storage with auto-login
- **Navigation persistence**: Cup/match/squad/series state survives app restarts
- **Read-back verification**: Submitted scores verified via GraphQL query
- **Double-series mode**: Navigate 6 series per shooter for efficiency
- **Component order**: Match list preserves SSI component order (1-Tarkkuus, 2-Pika, 3-Kuvio)

### Security (RSEC1–RSEC11)

All 11 registration security requirements implemented:

- **No user enumeration** — generic error responses only
- **Strict input validation** — regex/bounds on all fields
- **Request size limits** — 1KB registration, 10KB global
- **Rate limiting** — 4 limiters with IP logging and curfew tracking
- **Captcha anti-replay** — single-use, 15min TTL
- **HTML injection prevention** — `escapeHtml()` on all SSI data in email templates
- **Helmet + CORS** — locked to production origin
- **Admin credential isolation** — server-side env vars only

### Infrastructure

- **Render**: Single web service serving both UI and API
- **GitHub Actions**: CI pipeline — install → test → audit → build → deploy
- **Resend**: Transactional email from `no-reply@ssi.towi.me`

---

## Release 2.0 — WordPress Integration (2026-02-01)

**Requirements:** Req 38 ✅, 40 ✅, 43 ✅, 44 ✅, 45 ✅, 46 ✅

### Overview

WordPress Tapahtumakalenteri integration and batch processing capabilities.

### New Features

- **Calendar Event Creation**: Automatically creates events in Turun Reservilaiset WordPress calendar
- **Auto-Publish**: Validates SSI and WordPress URLs, then publishes calendar event
- **Statistics Update**: Updates shots fired count after Cup completion
- **2FA Support**: Handles email-based OTP authentication for WordPress
- **Batch Creation**: Create multiple events from a date list file
- **Single Authentication**: One OTP prompt for entire batch — sessions reused

### New Scripts

| Script | Purpose |
|--------|---------|
| `Connect-WordPress.ps1` | WordPress authentication with 2FA |
| `New-TapahtumakalenteriEvent.ps1` | Calendar event creation |
| `Update-TapahtumakalenteriEvent.ps1` | Statistics update |
| `New-KupittaaCupBatch.ps1` | Batch creation from date list |

---

## Release 1.0 — SSI Cup Automation (2026-01-25)

**Git tag:** `v1.0` | **Requirements:** Req 1–34 ✅, 37 ✅

### Overview

First release with full SSI Cup automation via PowerShell web scraping.

### Features

- **Cup Creation**: Automated RESUL CUP event creation on shootnscoreit.com
- **Match Creation**: Creates 3 child matches (Tarkkuus, Pika, Kuvio)
- **Match Linking**: Links matches to parent Cup as components
- **Squad Creation**: Creates 3 squads per match (Oma ase 1, Oma ase 2, Laina-ase)
- **YAML Configuration**: All settings in `kupittaa-cup-config.yml`
- **Duplicate Check**: Prevents duplicate event names
- **Test Mode**: `-TestMode` flag for safe testing
- **Username/Password Auth**: Login without manual session ID

### Architecture

- **Frontend**: React 19 + Tailwind CSS 4, built with Vite 7
- **Backend**: Express 5 proxy (JWT for GraphQL reads, session cookies for score writes)
- **Deployment**: Single Node.js process serves both API and built UI

### Known Limitations

- Venue coordinates must be added manually via SSI map UI
- Event deletion must be done manually

---

## Version Mapping

Historical git tags don't always match requirements release numbers. This table maps them:

| Requirements Release | Git Tag | Date | Key Feature |
|---------------------|---------|------|-------------|
| Release 1.0 | `v1.0` | 2026-01-25 | SSI Cup Automation |
| Release 2.0 | *(no tag)* | 2026-02-01 | WordPress Integration |
| Release 4.0 | `v4.0.0` | 2026-02-07 | Scoring + Registration |
| Release 5.0 + 6.0 | `v6.0.0` | 2026-02-12 | SRA Staffing + Management |
| Release 7.0 | `v7.0.0` | 2026-02-12 | Redis Sessions |
| Release 7.1 | *(post v7.0.0)* | 2026-02-14 | Management Availability |
| Release 7.2 | *(post v7.0.0)* | 2026-02-18 | Cup Management |
| Release 8.0 | *(post v7.0.0)* | 2026-02-20 | Tablet Scoring |

> **Note:** Release 3.0 (Scoring) and Release 5.0 (SRA Staffing) were never released independently — they shipped as part of Release 4.0 and Release 6.0 respectively. Package.json versions (`1.0.0`, `1.1.0`) track the scoring-ui/scoring-proxy components specifically, not the overall project releases.
