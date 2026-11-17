# TU Marketplace — Team Implementation and Integration Plan

**Project:** TU Marketplace (COSC 412, Fall 2026, Team 3)
**Version:** v1.2-draft (2026-11-16): adds the frontend lead's decisions FL-1 to FL-6 (§9.1; FL-6 = OpenAI as the AI provider) and the Git safety rules in §2.1. The full-team decisions in §9.2 are still pending.
**Presentation:** **Monday, November 30, 2026** (14 days from this draft)
**Authoritative specification:** Team 3 Project Report, UC-01 to UC-12 and REQ-01 to REQ-12
**Contracts this plan builds on:** [`api-integration-contract.md`](./api-integration-contract.md), [`database-specification.md`](./database-specification.md)

> **Ground rules (established by the team lead's instructions):**
> 1. The existing frontend design is final. **Its appearance, screens and navigation stay as they are.** The only new UI is what the requirements force: a login/register screen (UC-01, UC-02), a Log out button on Profile (UC-12), and loading/error text.
> 2. **Hosting is optional.** The target setup is Expo Go on an iPhone, plus Express running on a laptop, plus Supabase in the cloud.
> 3. Messaging, payments, delivery and profile editing are out of scope.
> 4. **Test device priority (FL-5): iPhone with Expo Go.** Android testing is optional, only if time allows after M4.

---

## 1. Roles

The report's Sprint 3 table lists these roles: Coordinator/PM (Alana Walsh), Architecture Lead (Joel Kezaala), Architecture Aid (Muhammad Abdullah Zia), and Research/Writers (Franklin Bolanos, Bahram Faisal Rahmani). **The name suggestions below follow those roles. Only R1 is fixed. The team confirms the rest (decision T1).**

| Role | Owns | Suggested owner |
|---|---|---|
| **R1 Frontend & Auth** | React Native app, Supabase Auth in the app, wiring the UI to the API, photo upload | **Franklin Bolanos (fixed)** |
| **R2 Database & Supabase** | Supabase project, schema, RLS, Storage bucket, seed data, Auth settings, email delivery | Joel Kezaala |
| **R3 Express API (listings core)** | `backend/` skeleton, auth middleware, endpoints 0–10 | Muhammad Abdullah Zia |
| **R4 Search history, AI recommendations, backend tests** | endpoints 11–12, AI service, automated API tests, Postman collection | Bahram Faisal Rahmani |
| **R5 Integration, QA, documentation, demo** | test plan per UC, device testing, contract upkeep, setup guide, demo script, slides, backup video | Alana Walsh |

---

## 2. Repository layout and Git workflow

```
TU-Marketplace/
├── frontend/            R1 (only R1 edits)
│   └── src/
│       ├── app/         existing screens (minimal edits)
│       ├── listings/    existing components (minimal edits)
│       ├── api/         NEW  client.ts, listings.ts, recommendations.ts, searchHistory.ts, uploads.ts, mock.ts
│       ├── auth/        NEW  AuthProvider.tsx, AuthScreen.tsx
│       └── lib/         NEW  supabase.ts
├── backend/             R3 + R4
│   ├── src/  app.js, server.js, config.js, middleware/, routes/, services/, validation/, mappers/
│   ├── tests/           R4 (R3 adds tests for its own routes)
│   ├── scripts/get-token.js
│   ├── api/tu-marketplace.postman_collection.json
│   └── .env.example
├── database/            R2   001_schema.sql … 005_seed_demo.sql, tests/rls_checks.sql, README.md
└── docs/                R5 maintains; contract changes need R1 + R3 review
```

**[PROPOSED] Branches (decision T2):**

| Branch | Owner | Based on |
|---|---|---|
| `feature/frontend-development` | R1 | already exists, built on the prototype |
| `feature/database` | R2 | `main` |
| `feature/backend-api` | R3, with R4 committing to `backend/tests`, `backend/src/services/ai*` and the recommendation routes (or a separate `feature/recommendations` branch) | `main` |
| `docs/integration` | R5 | `main` |

**Why this works:** each branch touches a different top-level folder, so merges don't conflict.

- **Merge into `main` through pull requests** with one reviewer. **Integration freeze: Tuesday, Nov 24.** After that, `main` gets bug fixes only.
- The frontend prototype isn't in `main` yet. R1 opens a PR from `feature/frontend-development` to `main` as soon as the read endpoints work (target Nov 21). That way everyone can run the full stack from `main`.
- **Never commit `.env`.** It's already git-ignored. Share Supabase values only in the team's private chat. The OpenAI key is not shared (FL-6).

### 2.1 Git safety rules (learned from the Nov 16 incident)

**What happened (cause established):**
1. A `git switch main` was run from `feature/frontend-development`.
2. `main` contains **no `frontend/` files**, so Git began deleting every tracked frontend file in alphabetical path order.
3. Git stopped at the 13th file (`assets/images/android-icon-foreground.png`), most likely because another program had that file open, and the switch was aborted.
4. The branch never changed, but the first 12 files (`.claude/`, `.gitignore`, `.vscode/`, `AGENTS.md`, `LICENSE`, `README.md`, `app.json`, the `expo.icon` assets, `android-icon-background.png`) were left deleted.
5. Running `npx expo start` without `app.json` then made Expo remove the `typedRoutes` entries from `tsconfig.json` and delete `expo-env.d.ts`. That is normal Expo behavior when `typedRoutes` is off.

**Rules for everyone:**
1. **Stop Expo/Metro (`Ctrl+C`) and Express before switching branches.** Close image previews and any program that has project files open. On Windows, an open file can make `git switch` fail halfway.
2. **Run `git status` before switching**, and commit or stash your work first.
3. **Until the frontend is merged into `main`, switching to `main` empties `frontend/`. That is expected, not a bug.** To *look at* another branch without disturbing your working folder, use a second folder:
   - `git worktree add ../TU-Marketplace-main main` creates it
   - `git worktree remove ../TU-Marketplace-main` removes it
4. **If a switch prints errors** (`unable to unlink`, `Deletion of directory … failed`, or you pressed `n` or `Ctrl+C`), **stop.** Run `git status` and `git branch --show-current`. If you're still on your branch and see unexpected ` D` files, run `git restore -- <those paths>` (or `git restore -- frontend/` if you have no uncommitted frontend changes). Don't run `expo start` until `app.json` is back.
5. **Never answer a Git prompt with `y`/`n` without reading it.** Never use `git reset --hard` or `git clean -fd` on a shared working folder.
6. Work only in `C:\Users\frank\Projects\TU-Marketplace`. The old copy at `OneDrive\Documents\TU-Marketplace` (Nov 5 snapshot, with the template folders and a nested `.git`) is out of date. Opening it by mistake brings back old files. Archive it once everyone agrees.

---

## 3. Shared prerequisites (Day 1, Tue Nov 17)

| # | Task | Owner | Output |
|---|---|---|---|
| P1 | Team meeting: approve the decisions (§9) and roles | R5 runs it | Decision log added to this file |
| P2 | Create the Supabase project. Invite all five members. Turn on Confirm email. Set password min = 8. | R2 | Project URL and publishable key in the private chat |
| P3 | Run `001_schema.sql` (at least `profiles` + its trigger) so sign-up works | R2 | R1 can test register/login |
| P4 | Check Supabase email delivery to a real `@students.towson.edu` inbox | R2 + R1 | Pass, or the SMTP fallback is chosen (database spec §11) |
| P5 | Network check: phone reaches laptop. Run any Node server on the laptop, open `http://<laptop-IP>:3000` in Safari on the iPhone. Test home Wi-Fi, campus Wi-Fi, and a phone hotspot. | R5 + R1 | A known-good network for demo day |
| P6 | OpenAI setup (FL-6). The frontend lead creates a **project-specific** OpenAI API key with a **monthly spending limit** on their personal account and puts it in `backend/.env` on the demo laptop **only**. Agree D15 (how R4 tests real calls). Re-check that `gpt-6-luna` is available and still priced as expected. | R1 (key), R4 | Key works on the demo laptop; it was never typed into chat, docs or Git |
| P7 | Pick the **demo laptop**: the one that will run Expo + Express on Nov 30 | Team | Node 22 installed; repo cloned |

---

## 4. Responsibilities

### R1 Frontend & Auth (Franklin)

**Principle:** add a thin data layer and keep the screens. Expected edits to existing files: small, targeted changes in `src/app/_layout.tsx`, `src/app/index.tsx`, `src/listings/ListingForm.tsx`, and `src/listings/ListingDetails.tsx` (optional). New code lives in `src/api/`, `src/auth/`, `src/lib/`.

| # | Task | Requirement | Files | Done when |
|---|---|---|---|---|
| F1 | Add packages **after team approval** (D13): `npx expo install @supabase/supabase-js @react-native-async-storage/async-storage`, plus anything else Supabase's current Expo quickstart lists (for example a URL polyfill) | — | `package.json`, lockfile | `npx tsc --noEmit` and the 9 tests still pass; app runs in Expo Go |
| F2 | Supabase client with AsyncStorage session persistence | REQ-02.4 | `src/lib/supabase.ts` | Session survives an app reload |
| F3 | `AuthProvider` (session state through `onAuthStateChange`) and a gate in `_layout.tsx`: no session → `AuthScreen`; session → the existing `Stack` | REQ-02, 12.5-6 | `src/auth/AuthProvider.tsx`, `src/app/_layout.tsx` | Logged-out users never see the marketplace |
| F4 | `AuthScreen`: Log in / Register toggle; email + password (+ confirm on register); Towson-domain and password checks; the error messages from contract §4; "check your email" state with **Resend**. Uses the existing `ui.input`, `ui.label`, `Action` and `styles.headline` styles, so it matches the app. | REQ-01, 02 | `src/auth/AuthScreen.tsx` | All UC-01/UC-02 alternate paths show the right message |
| F5 | Profile tab: show the email from `GET /me` or the session; **Log out** button; error if logout fails | REQ-12 | `index.tsx:293-306` | Logout returns to the login screen; failure is shown |
| F6 | API client: base URL from `EXPO_PUBLIC_API_URL`, Bearer token, JSON, standard error parsing → a typed `ApiError` | all | `src/api/client.ts` | Unit test for error parsing |
| F7 | API functions: `fetchListings`, `fetchListing`, `fetchMyListings`, `createListing`, `updateListing`, `markSold`, `deleteListing`, `recordSearch`, `fetchRecommendations`. Map `null` → `undefined` so the `Listing` type in `model.ts` **doesn't change**. | all | `src/api/*.ts` | Matches contract §5–7 |
| F8 | **Mock mode** (`EXPO_PUBLIC_USE_MOCK_API=true`): the same functions backed by `initialListings`, so the UI works before Express exists | — | `src/api/mock.ts` | App behaves exactly as today in mock mode |
| F9 | Replace `MOCK_USER_ID` with `session.user.id` at `index.tsx:52, 58, 95, 102, 166, 176` | REQ-07.6 | `index.tsx` | My Listings shows the logged-in user's items |
| F10 | Feed from `GET /listings`. Called on Home open/refresh, **on search submission** (keyboard Search key via `onSubmitEditing`, or tapping the existing search icon), and on category change **using the last submitted query**. Typing alone never calls the API (FL-2). Add a `submittedQuery` state and remove the per-keystroke local filter. Loading text and error text. | REQ-03, 04, 05 | `index.tsx:42-57, 220-281` | Same grid and chips; typing changes nothing until Search is pressed; data from Supabase |
| F11 | My Listings from `GET /me/listings` | REQ-10.5 | `index.tsx:58, 152-180` | Sold items still listed |
| F12 | **Photo upload spike (do this first, Nov 18):** upload one picked photo to Storage from Expo Go and display the URL | REQ-07.5 | throwaway branch | Photo visible from another device |
| F13 | Upload-before-save (contract §8.1–8.2): upload only local URIs; keep `https://` entries unchanged (seeded Unsplash photos included); **abort the save if any upload fails**, without silently dropping photos; client checks for max 8 photos and ≤ 5 MB each (FL-1); keep `mimeType`/`fileSize` (`ListingForm.tsx:63`) | REQ-07.5 | `src/api/uploads.ts`, `ListingForm.tsx` | Multi-photo create/edit keeps the order and the cover; editing a seeded listing keeps its Unsplash photo; airplane-mode upload shows the Photos error and saves nothing |
| F14 | Async `save` / `onSold` / `onDelete`; reset `saving.current` on failure (`ListingForm.tsx:83`); map `error.fields` → `FormErrors`. Editing a Sold listing stays Sold (FL-3). No UI change, because Edit is already offered for every owned listing (`MyListings.tsx:26`). | REQ-07, 08, 09, 10 | `index.tsx:92-114, 164-179`, `ListingForm.tsx:75-85` | Server validation messages appear under the fields; a Sold listing edited from My Listings still shows "Sold" |
| F15 | Record searches (contract §9, FL-2): on the **same submission event** as F10, call `POST /search-history` with the trimmed query (2+ chars) and the active category. **Only on submission.** Never on typing, inactivity, category change or refresh. Ignore failures. | REQ-04.6 | `index.tsx:222-233` | Exactly one row per submitted search; zero rows from typing or chip taps |
| F16 | Suggested for You: fetch when the tab opens; `ListingCard` grid; `message` in the existing `infoCard` | REQ-11 | `index.tsx:282-291` | All four `state` values look right |
| F17 (P1) | Details refresh through `GET /listings/:id`; "no longer available" notice | REQ-06.6 | `ListingDetails.tsx`, `index.tsx` | Deleted or sold item handled |

- **Dependencies:**
  - F2–F5 need only P2/P3, not Express.
  - F7–F8 need only this contract.
  - F10/F11 need R3's read endpoints. F13/F14 need R3's write endpoints and R2's bucket. F15/F16 need R4.
- **Independent testing:**
  - Run auth against Supabase directly.
  - Use mock mode for all screens.
  - `node --test tests/` for logic.
  - `npx tsc --noEmit`.
  - Add tests for the API mapping functions (null → undefined, error parsing).
- **Acceptance:**
  - Every UC-01 to UC-12 main and alternate path in R5's test plan passes on the iPhone against the real backend.
  - The UI is visually unchanged apart from the auth screen, the logout button, and loading/error text.
  - Tests and typecheck pass.
- **Handoff:** `frontend/.env.example`, a "how to run the app" section in `frontend/README.md`, and the list of the contract's endpoints in use.

### R2 Database & Supabase

| # | Task | Requirement | Files | Done when |
|---|---|---|---|---|
| D-1 | Create and configure the project (P2), the Auth settings, and the Site URL page (D3) | REQ-01, 02 | dashboard; `database/README.md` documents every setting | Verification email arrives and the link works |
| D-2 | Schema, triggers, view (database spec §4) | all | `database/001_schema.sql` | Runs cleanly on an empty project |
| D-3 | RLS policies (§5) | REQ-08.5, 09.3, 10.2 | `database/002_rls.sql` | §10 checks pass |
| D-4 | Storage bucket + policies (§6) | REQ-07.5 | `database/003_storage.sql` | Upload to your own folder works, another user's folder fails |
| D-5 | Seed lookups + demo users + 6 demo listings equivalent to `mock-data.ts` | — | `004_*.sql`, `005_*.sql` | `select * from listing_details` returns 5 Available + 1 Sold |
| D-6 | Email delivery decision (P4); create the demo-day accounts | REQ-01.5 | `database/README.md` | Real sign-up demo plus pre-made backup accounts |

- **Dependencies:** none. R2 is on the critical path, so start Nov 17.
- **Independent testing:** SQL Editor role impersonation (database spec §10), and the dashboard Table Editor.
- **Acceptance:** all nine checks in database spec §10 pass, and the SQL files re-run on a fresh project produce the same result.
- **Handoff to R1/R3/R4** (target **Thu Nov 19**):
  - project URL and publishable key
  - demo accounts and passwords (private chat)
  - confirmation that the view columns match database spec §3.7
  - bucket name

### R3 Express API (listings core)

| # | Task | Requirement | Files | Done when |
|---|---|---|---|---|
| A-1 | Project setup: `npm init`, Express, `@supabase/supabase-js`, `cors`, `dotenv`; scripts `npm run dev` / `npm test`. **Language decision T3:** plain JavaScript (recommended for speed) or TypeScript. | — | `backend/package.json`, `src/app.js`, `src/server.js`, `src/config.js`, `.env.example` | `GET /api/v1/health` works from the iPhone's Safari |
| A-2 | Error helper and global error handler (contract §3.1) | — | `src/lib/errors.js` | Every error matches the shape |
| A-3 | `requireAuth` middleware (contract §4.1) and a per-request Supabase client with the user's token | REQ-02-11 | `src/middleware/requireAuth.js`, `src/lib/supabase.js` | 401 without a token; `req.user.id` set with one |
| A-4 | Row → API mapper (snake_case → camelCase, `price` as a Number, `null`s) | — | `src/mappers/listing.js` | Unit-tested |
| A-5 | Validation mirroring `validateDraft` with identical messages (contract §5.4) | REQ-07.2-4, 08.4 | `src/validation/listing.js` | Unit tests reuse the cases from `frontend/tests/listings.test.cjs` |
| A-6 | `GET /me`, `/categories`, `/meetup-locations` | REQ-05.2 | `src/routes/me.js`, `src/routes/lookups.js` | Lookup order matches `model.ts` (test) |
| A-7 | `GET /listings` (q, category, limit) with `q` sanitizing | REQ-03-05 | `src/routes/listings.js` | Sold never returned; search on title/description |
| A-8 | `GET /listings/:id`, `GET /me/listings` | REQ-06, 10.5 | same | Sold visible only to its owner |
| A-9 | `POST /listings`, `PUT /listings/:id` with the image acceptance rules in contract §8.3: rule A (own folder + file exists via `HEAD`) and rule B (edit keeps existing URLs, copying their `storage_path`). Derive `storage_path` by removing the public prefix. **≥ 1 and ≤ 8 accepted photos (FL-1).** Never write `status` on edit (FL-3). `replace_listing_images`; roll back the listing if the image insert fails on create. | REQ-07, 08 | same + `src/services/listingsService.js` | 201/200 with full Listing; 400 `fields.images` for `[]`, 9 photos, `file://`, a foreign URL, or a missing upload; editing seeded "Office Chair" keeps its Unsplash photo; editing a Sold listing returns `status: "Sold"`; 403/404 |
| A-10 | `PATCH /listings/:id/status` (accepts only `"Sold"`), `DELETE /listings/:id`: read the `storage_path` values first, delete the row, then delete the non-NULL files | REQ-09, 10 | same | 409 on already Sold; 400 for `"Available"`; 204 on delete; seeded Unsplash images skipped without error |

- **Dependencies:** A-1–A-5 need only this contract. A-6+ need R2's D-2/D-3/D-5 (Nov 19). Until then, test against the shared project as soon as `001` runs.
- **Independent testing:**
  - `node:test` + `supertest` against the running app (R4 helps).
  - Postman or Thunder Client using a token from `scripts/get-token.js`. That script logs in a demo user with supabase-js and prints the access token.
  - curl.
- **Acceptance:** every endpoint 0–10 returns exactly the documented shapes and codes, and the Postman collection runs green against the demo data.
- **Handoff to R1:**
  - by **Fri Nov 20:** read endpoints running on the demo laptop
  - by **Sun Nov 22:** write endpoints
  - with each: the base URL, how to start the server (`backend/README.md`), and any contract change (through PR, contract §13)

### R4 Search history, AI recommendations, backend tests

| # | Task | Requirement | Files | Done when |
|---|---|---|---|---|
| S-1 | `POST /search-history` with the 10-minute de-duplication of identical repeated submissions. The frontend calls it only for submitted searches (FL-2), so no server-side timing logic is needed. | REQ-04.6 | `src/routes/searchHistory.js` | Rows inserted; an identical repeat within 10 minutes skipped |
| S-2 | **OpenAI service** (contract §10.2–10.3): `expandTerms(queries) → string[] \| null`. Uses the official **`openai`** npm SDK (`npm install openai` in `backend/` only). Responses API with Structured Outputs schema `{ terms: string[] }`. Model from `OPENAI_MODEL` (default `gpt-6-luna`), reasoning effort `low`, ~200 output tokens, 8 s timeout, at most 1 retry. Sends **only query strings**. Returns `null` immediately if `OPENAI_API_KEY` is empty. Never logs the key. Inject the OpenAI client so tests can replace it. | REQ-11.4 | `src/services/aiService.js`, `.env.example` (`OPENAI_API_KEY=` blank, `OPENAI_MODEL=gpt-6-luna`) | Unit tests with a **mocked** OpenAI client: valid terms; timeout; 401 bad key; 429 quota; 5xx; refusal/invalid JSON; empty key → `null` without a network call; the request contains no user ID or email |
| S-3 | Recommendation service (contract §10.1): history → expand → query → rank; `state` values | REQ-11.3-9 | `src/services/recommendationService.js` | Each `state` reachable in tests |
| S-4 | `GET /recommendations` route | REQ-11 | `src/routes/recommendations.js` | Never returns 5xx because of the AI service |
| S-5 | Backend test suite + `scripts/get-token.js` + Postman collection for **all** endpoints | all | `backend/tests/`, `backend/scripts/`, `backend/api/` | `npm test` green; collection documented |
| S-6 | Cost/usage note: tokens per call, calls per demo, cost at the current `gpt-6-luna` price (re-check OpenAI's pricing page), and how to change `OPENAI_MODEL` | FL-6 | `backend/README.md` | Frontend lead approves (their account pays) |
| S-7 | **Secret check** before every PR: `git grep -n "sk-"` and `git grep -n OPENAI_API_KEY=` must show no key value; `backend/.env` must appear in `git status --ignored` as ignored | FL-6 | — | Zero matches with a value |

- **Dependencies:** S-2 needs nothing (it's a standalone function). S-1/S-3 need R2's `search_history` and R3's A-1–A-4.
- **Independent testing:** run `aiService` from a small script with sample queries such as "desk lamp" and "calc textbook". Insert history rows by hand in the SQL Editor, then call the endpoint with Postman.
- **Acceptance:**
  - With history "desk lamp", the demo "Desk Lamp" listing is recommended, and every returned item is a real Available listing from PostgreSQL.
  - With no history → `no_history`.
  - With `OPENAI_API_KEY` blank, wrong, or the network off → `fallback` and still `200`.
  - Changing `OPENAI_MODEL` needs no code change.
- **Independent testing without the key (D15):** all automated tests use the mocked client, so they never call OpenAI or spend money. Real-call checks run only on the machine holding the key.
- **Handoff to R1 by Mon Nov 23:** endpoints running; example responses for each `state`.

### R5 Integration, QA, documentation, demo

| # | Task | Output | Due |
|---|---|---|---|
| Q-1 | Run the Day-1 decision meeting; record decisions in §9 of this file | decision log | Nov 17 |
| Q-2 | **Test plan:** one table per UC-01 to UC-12 with steps for the main path and **every alternate path** from the report, expected result, and the REQ numbers covered. Must include these frontend-lead rules:<br>• **FL-1:** create with 0 photos is blocked; a 9th photo is blocked; a > 5 MB photo is blocked; an upload failure in airplane mode saves nothing.<br>• **FL-2:** typing doesn't search; Search key/icon searches and records one history row; a chip change re-filters without recording.<br>• **FL-3:** edit a Sold listing → still Sold.<br>• **Seed:** edit a seeded listing → photo kept.<br>**Target device: iPhone + Expo Go (FL-5).** | `docs/test-plan.md` | Nov 20 |
| Q-3 | **Local setup guide:** how any teammate runs Supabase-connected Express + Expo on their laptop and phone (env files, IP address, firewall, `npx expo start -c`) | `docs/local-setup.md` | Nov 21 |
| Q-4 | Network plan for demo day (P5): which network, a hotspot backup, Windows firewall rule for Node on private networks | in `local-setup.md` | Nov 21 |
| Q-5 | Run the test plan **on the iPhone with Expo Go** after each milestone; file bugs (GitHub Issues) tagged with the UC number. **Android pass: optional**, only after M4 if time allows (FL-5). | test results | Nov 22, 24, 27 |
| Q-6 | Keep the contract and database spec in sync with what's built (through PR) | updated docs | ongoing |
| Q-7 | Demo script (which accounts, which listings, the order of UCs), slides, **backup screen recording** of the full demo | `docs/demo-script.md`, video | Nov 28 |
| Q-8 | Report updates: replace the DB section with the final schema; note the resolved discrepancies (database spec §7) | report | Nov 29 |

- **Independent testing:** Q-2 and Q-3 can be written from the contracts before any code exists.
- **Acceptance:** every UC row passes on the demo iPhone and laptop, the backup video exists, and setup works for at least two teammates following only the guide.

---

## 5. Integration sequence and timeline

```
Week 1                                           Week 2
Tue17 Wed18 Thu19 Fri20 Sat21 Sun22 | Mon23 Tue24 Wed25 Thu26 Fri27 Sat28 Sun29 Mon30
 P1-P7 ─┐                           |                  (Thanksgiving)
 R2 schema/RLS/storage/seed ──► M1  |
 R1 auth (Supabase only) ─────► M1  |
 R1 upload spike ──┘                |
 R3 skeleton+auth+reads ───────────► M2
 R1 api layer + mock ──► wire reads ─► M2
 R4 AI service ───────────► search-history + recs ──► M3
 R3 writes ────────────────────────► M2
 R1 wire writes + uploads ─────────────────► M3
 R1 Suggested tab ────────────────────────► M3 (freeze)
 R5 test plan ─────► test M1 ──► test M2 ──► test M3 ──► full regression ──► rehearse ──► PRESENT
```

| Milestone | Date | Must be true | Demo-able UCs |
|---|---|---|---|
| **M0 Decisions** | Tue Nov 17 | §9 decisions approved; Supabase project exists; email delivery tested | — |
| **M1 Auth + DB** | Thu Nov 19 | Register → verify → log in → log out works in Expo Go against Supabase. Schema/RLS/seed applied. Photo-upload spike succeeded (or the fallback was chosen). | UC-01, 02, 12 |
| **M2 Read + write API** | Sun Nov 22 | Feed, search, filter, details and My Listings show **Supabase data on the iPhone**. Create/edit/sold/delete work through Postman. | + UC-03-06 |
| **M3 Feature complete** | **Tue Nov 24** (freeze) | Create/edit with real photo upload, sold, delete, search recording, and Suggested for You all work on the iPhone. All branches merged to `main`. | all UC-01-12 |
| **M4 Hardened** | Fri Nov 27 | Full test plan passes twice in a row from a fresh `main` checkout on the demo laptop | all |
| **Rehearsal** | Sat–Sun Nov 28–29 | Two timed run-throughs; backup video recorded; slides done | — |
| **Presentation** | **Mon Nov 30** | — | — |

**Thanksgiving is Thursday Nov 26.** Plan for no work that day. That's why the freeze is Nov 24.

**Connection order (why this sequence):**

1. **Supabase Auth first.** It needs no Express, and every other endpoint needs a token.
2. **Database next.** Express can't return real data without it.
3. **Read endpoints before writes.** That proves the token → Express → RLS → view chain with no side effects.
4. **Photo upload is prototyped early** (Nov 18). It's the least certain step, but it's wired in late, after writes work.
5. **AI last, built behind a fallback.** The marketplace works even if AI work slips, which REQ-11.9 requires anyway.

---

## 6. Running everything locally (the target setup)

| Piece | Where it runs | Command | Reached at |
|---|---|---|---|
| Supabase (Auth, DB, Storage) | cloud | — | `https://<ref>.supabase.co` |
| Express API | demo laptop | `cd backend && npm run dev` | `http://<laptop-IP>:3000/api/v1` |
| Metro (Expo dev server) | demo laptop | `cd frontend && npx expo start -c` | QR code → Expo Go |
| App | iPhone, Expo Go | scan the QR code | — |

**Demo-day network checklist (R5 owns it):**

1. Laptop and iPhone are on the **same** network. Campus Wi-Fi often blocks device-to-device traffic, so **plan on a phone hotspot**.
2. Find the laptop IP (`ipconfig` → IPv4 address). Put it in `frontend/.env` as `EXPO_PUBLIC_API_URL`. Restart Expo with `-c`.
3. Windows firewall: allow Node.js on *Private* networks, and mark the hotspot as a *Private* network.
4. Open `http://<IP>:3000/api/v1/health` in Safari on the iPhone **before** opening the app.
5. Backup plans: pre-created demo accounts, already-seeded listings, and the recorded video.

**Optional hosting (only after M4, decision T4):** deploy `backend/` to a free Node host, then change only `EXPO_PUBLIC_API_URL`. Nothing else in the contract changes. Don't start this before Nov 27.

---

## 7. Priorities for November 30

| Priority | Items |
|---|---|
| **P0: must demo** | UC-01 register with verification; UC-02 log in; UC-12 log out; UC-03 browse; UC-04 search (with history recorded); UC-05 filter; UC-06 details with listing-specific contact; UC-07 create with photo upload; UC-08 edit; UC-09 delete with confirmation; UC-10 mark Sold (disappears from the feed, stays in My Listings); **UC-11 Suggested for You with a real AI call and the fallback** |
| **P1: should have** | Resend verification email; details refresh / "no longer available" (F17); deleting Storage files on listing delete; the "already registered" message; loading indicators |
| **P2: only if time** | **Android testing in Expo Go (FL-5)**; stripping photo location metadata (contract §8.4); loading categories/locations from the API; Sold badge color fix (audit D9); removing the `demo-` hint in `ListingDetails.tsx:42`; online hosting; pagination; renaming `app.json` `"name": "frontend"` |
| **Out of scope** | Messaging, payments, profile editing/pictures, re-listing Sold items (FL-3; editing Sold listings **is** in scope), private photo bucket with signed URLs (FL-4, after the class), moderation, push notifications, refactoring navigation into routes |

**If time runs short, cut in this order:** P2 → P1 → make the AI expansion optional (the fallback path still satisfies the REQ-11 flow) → never cut auth or CRUD.

---

## 8. Integration handoff checklist

Each handoff is posted in the team chat **and** recorded in R5's test log:

| From → To | Contents |
|---|---|
| R2 → all | Project URL, publishable key, demo accounts (private), applied SQL file list, "§10 checks passed" |
| R3 → R1, R4, R5 | Base URL on the demo laptop, `backend/README.md` start instructions, Postman collection, any contract PRs |
| R4 → R1, R5 | Example `GET /recommendations` responses for each `state`, OpenAI cost note (S-6), how to simulate an AI failure (blank `OPENAI_API_KEY`), secret check result (S-7) |
| R1 → R5 | Build in Expo Go from `main`, `frontend/.env.example`, a list of new UI text (auth screen, errors) |
| R5 → all | Test results per UC, open bugs, go/no-go for each milestone |

---

## 9. Decision status

### 9.1 Approved by the frontend lead (Franklin Bolanos, 2026-11-16)

These are settled for the frontend. Endpoints and app appearance are unchanged. Details: `api-integration-contract.md` §0.

| ID | Decision | Affects | Full-team action needed |
|---|---|---|---|
| FL-1 | ≥ 1 photo required to create/save; max 8; ≤ 5 MB each; the API enforces it, including failed uploads | R1, R3, R2 (bucket limit), R5 | ⚠ **Approve.** Stricter than REQ-07, which treats images as optional. |
| FL-2 | Search and history recording happen only on explicit submission (Search key or search icon); category changes re-query the last submitted search and record nothing; no recording on inactivity | R1, R4 | None (endpoints unchanged) |
| FL-3 | Owners may edit Sold listings; edits never change Sold back to Available | R1, R2, R3 | None |
| FL-4 | Public-read photo bucket for the demo; anyone with a URL can view an image without a Towson account | R2, R1 | ⚠ **Acknowledge** the privacy trade-off |
| FL-5 | iPhone + Expo Go is the priority test target; Android optional | R5, R1 | None |
| FL-6 | AI provider = **OpenAI API** on the frontend lead's personal account; official `openai` SDK in `backend/` only; `OPENAI_API_KEY`; configurable `OPENAI_MODEL` (default `gpt-6-luna`, verified 2026-11-16); same architecture and fallback | R4, R1 | Agree **D15** (key access for testing) |

### 9.2 Still requires agreement from the full team

**Technical decisions**, fully described in the contracts:
- **D1, D2, D3, D7, D9, D11, D12, D15:** [`api-integration-contract.md` §12.2](./api-integration-contract.md). D4, D5, D6, D8 and D10 were replaced by FL-1 to FL-3 and FL-6.
- **Database discrepancies X1–X17:** [`database-specification.md` §7](./database-specification.md). X12 is the FL-1 photo rule.

**Team/process decisions:**

| ID | Decision | Proposed |
|---|---|---|
| T1 | Role assignments R2–R5 | As suggested in §1 |
| T2 | Branch strategy and Nov 24 freeze | §2 |
| T3 | Backend language | Plain JavaScript (Node 22, ES modules) |
| T4 | Online hosting | Only after M4; optional |
| T5 | Where secrets are shared | Supabase values in the team's private chat only, never Git. **The OpenAI key is not shared at all** (FL-6, D15). |
| D13 | Adding frontend packages with `npx expo install`: `@supabase/supabase-js`, `@react-native-async-storage/async-storage`, `expo-crypto` (UUID file names, contract §8.1), plus anything Supabase's current Expo guide requires | Approve |
| D14 | Demo accounts: a real Towson inbox for the live sign-up, plus pre-made confirmed accounts as backup | Approve |

**Decision log** (fill in at the Nov 17 meeting):

| ID | Agreed outcome | Date |
|---|---|---|
| | | |
