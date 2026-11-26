# TU Marketplace — Frontend/Backend API Integration Contract

**Project:** TU Marketplace (COSC 412, Fall 2026, Team 3)
**Version:** **v2.0, final implementation baseline (2026-11-16).** All decisions are final (§0). Only the items marked **[VERIFY]** remain open, and those are technical checks, not team decisions.
**Applies to:** `frontend/` (Expo SDK 58, React Native 0.88, TypeScript), the planned `backend/` (Node.js + Express), and Supabase (Auth, PostgreSQL, Storage)
**Authoritative specification:** Team 3 Project Report, UC-01 to UC-12 and REQ-01 to REQ-12
**Companion documents:** [`database-specification.md`](./database-specification.md), [`team-implementation-plan.md`](./team-implementation-plan.md)

> **This document replaces** the endpoint design in [`backend-api-requirements.md`](./backend-api-requirements.md). That earlier draft proposed passwordless one-time-code login run by Express. The report's REQ-01 and REQ-02 require **email + password through Supabase Authentication**, so the authentication part of that draft no longer applies. Its analysis of the frontend code is still accurate and is reused here.

### How to read this document

Every rule is tagged with where it comes from:

| Tag | Meaning |
|---|---|
| **[REQ-xx]** | **Established.** Required by the project report. Not negotiable without changing the report. |
| **[CODE]** | **Established.** How the existing frontend already behaves (file and line given). |
| **[FL-x] / [FINAL Dx]** | **A final decision** in the team's approved baseline (§0). |
| **[BASELINE]** | A design rule of this approved baseline (error format, limits, algorithms). It changes only through §13. |
| **[VERIFY]** | **A technical assumption still to be confirmed by the implementer** (Supabase or Expo behavior, SDK call shapes, model availability). If a check fails, the implementer proposes a fix through §13. The functionality doesn't change silently. |

All file references under `src/` are relative to `frontend/`.

---

## 0. Final decision baseline (2026-11-16)

The team has completed its decision process. **These decisions replace every earlier proposed default.** Nothing below changes the 12 use cases, the endpoint list, or the frontend's appearance and navigation.

### 0.1 Finalized technical decisions

| ID | Final decision | Where it applies |
|---|---|---|
| **FL-1** | **Every listing has 1 to 4 photos, each at most 5 MB.** This is enforced consistently by frontend validation, Express validation, database constraints, Storage bucket settings, and tests. It is stricter than REQ-07, which lists images "if provided". The team accepted that as a deliberate project rule (database spec X12). | §5.1, §5.4, §7 (endpoints 7–8), §8; database spec §3.5, §4, §6, §10 |
| **FL-2** | **Search runs only when submitted:** the keyboard **Search** key, or tapping the existing search icon. Typing alone never calls the API or records history. On submit: `GET /listings` + `POST /search-history`. A category change re-runs `GET /listings` with the **last submitted** query and records nothing. | §7 (endpoints 4, 11), §9 |
| **FL-3** | **Owners may edit Sold listings. Nothing can change a Sold listing back to Available.** | §5.1, §7 (endpoints 8–9); database spec §4.1 |
| **FL-4** | **Public-read Supabase Storage bucket** for listing photos. **Anyone who has an image URL can view that image without a Towson account.** The privacy implications are documented in §8.4. | §8.1, §8.4; database spec §6 |
| **FL-5** | **iPhone with Expo Go is the priority test target.** Android testing is optional if time allows. | §8.1; team plan §4, §6 |
| **FL-6** | **OpenAI performs AI keyword expansion.** The official `openai` npm SDK runs in the backend only, with `OPENAI_API_KEY` and a configurable `OPENAI_MODEL` (default `gpt-6-luna`). The architecture and fallback are unchanged. | §10 |
| **D1** | Express uses `supabase-js`, **forwarding the authenticated student's JWT** so RLS applies to every query. No service-role key is needed. | §2, §4.1 |
| **D2** | Minimum password length is **8 characters**, set in Supabase and checked in the app. | §4 |
| **D3** | A **simple email-verification confirmation page** is the Supabase Site URL. | §4.2 |
| **D7** | The **frontend uploads photos directly to Supabase Storage**, and Express receives only URLs. | §8 |
| **D9** | **The authenticated student's own listings are excluded** from AI recommendations. | §10.1 |
| **D11** | **Listing IDs are sequential integers** in PostgreSQL. The API sends them as **strings** (`"42"`), which keeps the frontend's `id: string` type. **Student/user IDs stay UUIDs**, because Supabase Auth uses UUIDs. | §3, §5.1, §7; database spec §3–§5, §9 |
| **D12** | PostgreSQL stores the **exact frontend display strings** (`'Like New'`, `'Dorm Supplies'`, `'Available'`). | §5.2; database spec §3–§4 |
| **D13** | The required Expo-compatible frontend dependencies are approved: `@supabase/supabase-js`, `@react-native-async-storage/async-storage`, `expo-crypto`, plus anything Supabase's current Expo guide requires [VERIFY]. Install them with `npx expo install` when implementation starts. | team plan F1 |
| **D15** | **The AI teammate gets a separate, restricted OpenAI API key**, delivered through a secure channel. Nobody else's key is shared. | §10.3 |

### 0.2 Delegated assignments (decided by the responsible people, not by this document)

| ID | Delegation |
|---|---|
| **T1** | **Franklin Bolanos owns the frontend and frontend authentication (role R1).** The classmates assign roles R2–R5 among themselves. This document names nobody else. |
| **T3** | **The backend developers choose the backend language** (JavaScript or TypeScript). File names in this document use `.js` as placeholders; read `.ts` if TypeScript is chosen. |

### 0.3 Process and presentation choices

| ID | Choice |
|---|---|
| **T2** | Separate feature branches and reviewed pull requests. **November 24 is a flexible integration target**, not a hard freeze. |
| **T4** | Develop and demonstrate **locally first** (Expo Go + Express on a laptop, Supabase in the cloud). Online hosting is optional. |
| **T5** | Secrets live only in **Git-ignored `.env` files**. Sensitive values are transferred through a secure channel, never through Git, docs or group chats that store messages in plain text. |
| **D14** | Prepare **both** a real Towson registration and **pre-confirmed backup accounts**. **The presentation sequence is chosen during rehearsals.** |

---

## 1. Plain-language glossary

| Term | Meaning in this project |
|---|---|
| **API** | The set of URLs the app calls to read or change data. Our API is the Express server. |
| **Endpoint** | One URL plus one HTTP method, for example `GET /api/v1/listings`. |
| **HTTP method** | The verb: `GET` reads, `POST` creates, `PUT` replaces, `PATCH` changes part of something, `DELETE` removes. |
| **REST / JSON** | REST is the convention of using URLs and HTTP methods for resources. JSON is the text format for request and response bodies. It looks like a Python dict. |
| **Status code** | A number in every HTTP response: `200` OK, `201` created, `204` OK with no body, `400` bad input, `401` not logged in, `403` not allowed, `404` not found, `409` conflict, `500` server bug. |
| **Supabase Auth** | A hosted login service. It stores accounts and passwords, sends verification emails, and issues tokens. |
| **Session / access token (JWT)** | After login, Supabase gives the app a signed string called a JWT. The app sends it with every Express request as `Authorization: Bearer <token>`. Express checks it to learn who the user is. Think of it as a signed, expiring ID badge. |
| **RLS (Row-Level Security)** | PostgreSQL rules that decide which rows each logged-in user may read or change. They are enforced by the database itself. |
| **Supabase Storage / bucket** | A file store for photos. A *bucket* is a named folder (ours is `listing-images`). |
| **Publishable (anon) key** | A Supabase key that is safe to put in the app. It only identifies the project. RLS still controls data access. |
| **Environment variable (`.env`)** | Settings such as URLs and keys, kept in a file that Git ignores. In Expo, only variables starting with `EXPO_PUBLIC_` reach the app, and anyone can read them. |
| **CORS** | A browser-only safety rule. Expo Go on a phone ignores it. Express only needs it for Expo web. |
| **Submitted search** | A search the student explicitly triggers by pressing the keyboard **Search** key or tapping the search icon. Only submitted searches call the API or record history (FL-2). Typing alone does neither. |
| **Public-read bucket** | A Storage bucket where anyone who knows a file's URL can download it. No login is needed to *view*. Uploading and deleting still require login (FL-4). |

---

## 2. Architecture

```
┌──────────────────────────────┐
│ Expo Go app on iPhone        │
│ (frontend/src)               │
│                              │
│  supabase-js ───────────────────► Supabase Auth      (sign up, log in, log out, sessions)
│  supabase-js ───────────────────► Supabase Storage   (upload photo → public URL)
│                              │
│  fetch + Bearer token ──┐    │
└─────────────────────────┼────┘
                          ▼
┌──────────────────────────────┐       ┌───────────────────────────────┐
│ Express API on a laptop      │──────►│ Supabase PostgreSQL (cloud)   │
│ http://<laptop-LAN-IP>:3000  │       │ tables + RLS policies         │
│ (backend/)                   │       └───────────────────────────────┘
│                              │──────►  OpenAI API (REQ-11.4; keywords only)
└──────────────────────────────┘
```

**Established [REQ-02.2, REQ-07.5, REQ-11.4, REQ-12.3]:** Supabase Authentication handles login and logout. Supabase Storage handles images. Express calls the external AI service.

**[BASELINE] Routing rules:**

1. **All listing data, search history and recommendations go through Express.** The app never reads or writes the database tables directly. Validation and ownership checks then live in one place, and the OpenAI API key stays on the server (§10.3).
2. **Authentication calls go from the app straight to Supabase Auth** (see §4). Express never sees a password.
3. **Photo files go from the app straight to Supabase Storage** (see §8). Express receives only the resulting URLs.
4. **[FINAL D1] How Express talks to the database:** Express uses `@supabase/supabase-js` with **the caller's own access token** forwarded on each request. RLS then applies to every query as a second safety net. Express needs only the project URL and the publishable key, so **no service-role (admin) key is needed anywhere**. The `pg` package with a direct connection string is **not** used, because it would bypass RLS.

---

## 3. Global conventions

| Topic | Convention | Source |
|---|---|---|
| Base URL | `EXPO_PUBLIC_API_URL`, for example `http://192.168.1.23:3000/api/v1`. All paths below are relative to `/api/v1`. A phone cannot reach `localhost` on the laptop, so use the laptop's network IP. | [BASELINE] |
| Format | JSON in and out (`Content-Type: application/json`) | [BASELINE] |
| Auth header | `Authorization: Bearer <Supabase access token>` on every endpoint except `GET /health` | [REQ-03 to REQ-11 preconditions: "The student is logged in"] |
| Field names | **camelCase**, exactly matching `Listing` in `src/listings/model.ts:6-20`. The database uses snake_case. Express converts between them. | [CODE] [BASELINE] |
| Listing IDs | **[FINAL D11]** Sequential integers in the database (`bigint` identity: 1, 2, 3…). **The JSON always carries them as strings** (`"id": "42"`), so the frontend's `id: string` stays unchanged. In URLs: `/listings/42`. A path `:id` must match `^[1-9][0-9]{0,17}$`, or the API returns `400 VALIDATION_ERROR` ("Invalid listing id."). Express converts with `String(row.listing_id)` on output and `Number(req.params.id)` on input. Values stay far below `Number.MAX_SAFE_INTEGER`. | [FINAL D11] [CODE] `id: string` |
| User IDs | **UUID strings** from Supabase Auth (`sellerId`, `GET /me` `id`), unchanged | [FINAL D11] |
| Timestamps | ISO-8601 UTC strings, for example `"2026-11-01T12:00:00Z"` | [CODE] `createdAt: string` |
| Money | JSON number with at most 2 decimals (`240`, `14.5`, `0`). Stored as `NUMERIC(8,2)`. | [REQ-07.4] [CODE] `model.ts:42` |
| Enum values | **The exact display strings** the frontend uses (§5.2), case-sensitive | [CODE] `model.ts:1-5` |
| Missing optional values | Responses send **`null`** and never leave the key out. Requests may send `null` or omit the key. | [BASELINE] |
| Unknown request fields | Ignored. `id`, `sellerId`, `status`, `createdAt`, `updatedAt` in a create/edit body are **ignored**, never trusted. | [CODE] `tests/listings.test.cjs:40-46` |

### 3.1 Standard error response [BASELINE]

Every `4xx`/`5xx` response has this shape:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "One or more fields are invalid.",
    "fields": {
      "price": "Enter a nonnegative price with up to two decimal places.",
      "contactEmail": "Provide an email address or phone number."
    }
  }
}
```

| Field | Type | Notes |
|---|---|---|
| `error.code` | string | One of the codes below. The frontend branches on this, never on `message`. |
| `error.message` | string | Human-readable. Safe to show. Never contains stack traces or SQL. |
| `error.fields` | object, optional | Only for `VALIDATION_ERROR`. **Keys must be the frontend field names** (`title`, `description`, `price`, `category`, `condition`, `images`, `preferredMeetupLocation`, `contactEmail`, `contactPhone`). The form can then show each message under the right input (`FormErrors`, `model.ts:28`). |

| HTTP | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid body or query parameters |
| 401 | `UNAUTHENTICATED` | Missing, invalid or expired token |
| 403 | `EMAIL_NOT_VERIFIED` | Token is valid but the email is unverified (defensive; Supabase should prevent this) [REQ-01.6, REQ-02.3] |
| 403 | `FORBIDDEN` | The listing exists but the caller does not own it [REQ-08.5, REQ-09.3, REQ-10.2] |
| 404 | `NOT_FOUND` | No such listing, or it is not visible to the caller (for example Sold and not the owner) [REQ-06.6] |
| 409 | `ALREADY_SOLD` | Mark-as-Sold on a listing that is already Sold [UC-10 alternate path] |
| 500 | `INTERNAL` | Unexpected server or database error |

---

## 4. Authentication: Supabase directly, not Express

**Established:** Supabase Authentication performs registration, verification, login and logout [UC-01, UC-02, UC-12, REQ-02.2, REQ-12.3]. Email and password are the inputs [REQ-01, REQ-02].

The frontend uses the `supabase-js` client (`src/lib/supabase.ts`, new). **There are no Express endpoints for any of these operations.**

| Operation | Requirement | Frontend call (supabase-js v2) | Notes |
|---|---|---|---|
| Register | REQ-01.1-5 | `supabase.auth.signUp({ email, password })` | Before calling, the app checks that the email ends in `@students.towson.edu` (REQ-01.2) and validates the password (REQ-01.3). With "Confirm email" on, Supabase sends the verification email and returns **no session**. The app shows "Check your Towson email to verify your account." |
| Reject already-registered email | REQ-01.4 | Same call | **Verify during the spike:** with email confirmation on, Supabase does not return an error for an existing address, to avoid revealing which emails exist. It returns a user whose `identities` array is empty. The app treats `data.user?.identities?.length === 0` as "This email is already registered. Log in instead." |
| Resend verification | REQ-01.7, UC-01 alternate path (expired) | `supabase.auth.resend({ type: 'signup', email })` | Button on the "check your email" message [BASELINE, P1] |
| Log in | REQ-02.1-4 | `supabase.auth.signInWithPassword({ email, password })` | Success returns a session (access + refresh token). Error `email_not_confirmed` → "Verify your email first" (REQ-02.3). Any other credential error → "Incorrect email or password." It must not say which one is wrong (REQ-02.5). |
| Keep session / refresh | REQ-02.4 | Client options `{ auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false } }` plus `onAuthStateChange` | Follow Supabase's current Expo/React Native quickstart for the exact setup, including starting and stopping auto-refresh when the app goes to the background. |
| Get token for Express | REQ-03 to REQ-11 | `(await supabase.auth.getSession()).data.session?.access_token` | Attached by `src/api/client.ts` (new) to every request |
| Current user ID | replaces `MOCK_USER_ID` (`model.ts:29`) | `session.user.id` | Used where `MOCK_USER_ID` is used today: `index.tsx:52, 58, 95, 102, 166, 176` |
| Log out | REQ-12.1-7 | `await supabase.auth.signOut()` | If `error` is returned, show "Logout failed. Try again." and stay logged in (REQ-12.7). On success, the auth listener clears state and shows the login screen (REQ-12.4-5). |

**Password rules [FINAL D2]:** REQ-01.3 says "password security requirements" without defining them. Final rule: **at least 8 characters**, set in the Supabase dashboard (Auth → Providers → Email, or Auth → Policies, depending on the dashboard version). The app checks the same minimum before calling `signUp`.

**Towson-only enforcement [REQ-01.2], in two layers [BASELINE]:**

1. The app rejects other domains before calling Supabase, with a friendly message.
2. The database rejects them too. The `profiles` table only accepts `@students.towson.edu` emails, and a trigger creates a profile row whenever Supabase creates a user. If the email is wrong, the insert fails, so the sign-up fails. See `database-specification.md` §4.1. This also blocks anyone who calls Supabase directly and skips the app.

### 4.1 How Express checks a token [BASELINE]

`backend/src/middleware/requireAuth.js` (new) does the following on every protected route:

1. Reads `Authorization: Bearer <token>`. If it's missing → `401 UNAUTHENTICATED`.
2. Calls `supabase.auth.getUser(token)`. This asks Supabase whether the token is valid and returns the user. If it's invalid or expired → `401`.
3. If `user.email_confirmed_at` is null → `403 EMAIL_NOT_VERIFIED`.
4. Sets `req.user = { id, email }` and `req.db`, a supabase-js client that sends the user's token, so RLS applies.

`sellerId` is **always** `req.user.id`. Express never accepts it from the client.

### 4.2 Email verification link [FINAL D3]

The verification email contains a link. Clicking it confirms the account on Supabase's servers first, then redirects to the project's **Site URL**. We are not building deep links. **Final:** the Site URL points to a **simple confirmation page** that says "Email verified — return to TU Marketplace and log in". The student then logs in in the app. Even if the redirect page fails to load, the account is already verified. Where the page is hosted is an implementation detail for the database/Supabase owner, for example any free static page. [VERIFY that the link works from a Towson inbox on iPhone.]

---

## 5. Shared Listing data model

### 5.1 `Listing` (API response shape)

This is **compatible with the frontend type `Listing` in `src/listings/model.ts:6-20` without changing that type.** The frontend's API layer (`src/api/listings.ts`, new) converts `null` contacts to `undefined` and ignores `updatedAt`.

| Field | JSON type | Always present | Set by | Rule / source |
|---|---|---|---|---|
| `id` | string (**integer as text**, for example `"42"`) | yes | server (database identity) | [FINAL D11] [CODE] `id: string` |
| `sellerId` | string (UUID) | yes | server, from the token | [REQ-07.6] [FINAL D11] |
| `title` | string | yes | client | trimmed, 1–100 chars [REQ-07.2] [BASELINE limit] |
| `description` | string | yes | client | trimmed, 1–2000 chars [REQ-07.2] [BASELINE limit] |
| `price` | number | yes | client | ≥ 0, at most 2 decimals, ≤ 999999.99 [REQ-07.4] |
| `category` | string enum | yes | client | §5.2 [REQ-07.2] |
| `condition` | string enum | yes | client | §5.2 [REQ-07.2] |
| `images` | string[] | yes | client (Storage URLs, or preserved existing URLs) | ordered, `[0]` is the cover, **1–4 items, each file ≤ 5 MB** [FL-1]. Acceptance rules in §8.3. |
| `preferredMeetupLocation` | string enum | yes | client | §5.2 [REQ-07.2] |
| `contactEmail` | string \| null | yes (nullable) | client | listing-specific contact [REQ-06.3, REQ-07.3] |
| `contactPhone` | string \| null | yes (nullable) | client | listing-specific contact [REQ-06.3, REQ-07.3] |
| `status` | `"Available"` \| `"Sold"` | yes | server | Starts as `Available` [REQ-07.7]. Only the status endpoint changes it, and only to `Sold` [REQ-10.3]. **Editing a Sold listing keeps it Sold** [FL-3]. |
| `createdAt` | string (ISO) | yes | server | [CODE] |
| `updatedAt` | string (ISO) | yes | server | extra field the frontend ignores |

Example:

```json
{
  "id": "42",
  "sellerId": "7f9d2c1e-3b4a-4c8e-9a51-2f0e6d7b8c90",
  "title": "Study Laptop",
  "description": "Works great for coursework. Charging cable included.",
  "price": 240,
  "category": "Electronics",
  "condition": "Good",
  "images": [
    "https://<project-ref>.supabase.co/storage/v1/object/public/listing-images/7f9d2c1e-.../a1b2.jpg"
  ],
  "preferredMeetupLocation": "University Union",
  "contactEmail": "jdoe12@students.towson.edu",
  "contactPhone": null,
  "status": "Available",
  "createdAt": "2026-11-20T15:04:05Z",
  "updatedAt": "2026-11-20T15:04:05Z"
}
```

**Important [CODE]:** the Details screen renders the same object the feed returned (`index.tsx:50`, `140-145`). So **every list endpoint returns complete Listing objects**, with all images, the description and the contacts. Without that, the details screen would be missing data.

### 5.2 Enumerations (exact, case-sensitive) [CODE `model.ts:1-5`]

| Enum | Allowed values (display order) |
|---|---|
| `category` | `Electronics`, `Textbooks`, `Furniture`, `Dorm Supplies`, `Clothing`, `Other` |
| `condition` | `New`, `Like New`, `Good`, `Fair`, `Poor` |
| `preferredMeetupLocation` | `University Union`, `Cook Library`, `West Village`, `Science Complex`, `College of Liberal Arts`, `SECU Arena` |
| `status` | `Available`, `Sold` |

`"All"` is a **UI-only** chip value (`index.tsx:43`, `236`). The frontend never sends it. "All" means "omit the `category` parameter" (REQ-05.6, clearing the filter).

### 5.3 `ListingInput` (create/edit request body)

This is exactly what `parseDraft()` returns (`model.ts:59-68`). The TypeScript type `ListingInput` (`model.ts:21`) does not change.

```json
{
  "title": "Study Laptop",
  "description": "Works great for coursework. Charging cable included.",
  "price": 240,
  "category": "Electronics",
  "condition": "Good",
  "images": ["https://<project-ref>.supabase.co/storage/v1/object/public/listing-images/<userId>/a1b2.jpg"],
  "preferredMeetupLocation": "University Union",
  "contactEmail": "jdoe12@students.towson.edu",
  "contactPhone": null
}
```

### 5.4 Server-side validation (must mirror `validateDraft`, `model.ts:38-57`)

**Established [REQ-07.2-4, REQ-08.4]:** the same rules apply to create and edit. Use **the exact frontend messages** so the form shows consistent text.

| Field | Rule | `fields` message |
|---|---|---|
| `title` | non-empty after trim; ≤ 100 chars [BASELINE] | `Enter a title.` |
| `description` | non-empty after trim; ≤ 2000 chars [BASELINE] | `Describe your item.` |
| `price` | number, finite, ≥ 0, ≤ 999999.99, at most 2 decimals | `Enter a nonnegative price with up to two decimal places.` |
| `category` | one of §5.2 | `Select a category.` |
| `condition` | one of §5.2 | `Select an item condition.` |
| `preferredMeetupLocation` | one of §5.2 | `Select a preferred meetup location.` |
| `images` | **[FL-1]** An array of **1 to 4** strings, no duplicates. Every entry must pass the acceptance rules in §8.3: either an uploaded photo in the caller's own Storage folder that **actually exists**, or (when editing) a photo the listing already has. | Empty or missing → `Add at least one photo.` · More than 4 → `You can add up to 4 photos.` · Local URI, foreign URL or another user's folder → `Photos must be uploaded from this app before saving.` · Upload not found in Storage → `One or more photos didn't finish uploading. Please add them again.` |
| contact rule | at least one of `contactEmail` / `contactPhone` is non-empty (error key `contactEmail`) | `Provide an email address or phone number.` |
| `contactEmail` | `null`/empty, or matches `^[^\s@]+@[^\s@]+\.[^\s@]+$` | `Enter a valid email address.` |
| `contactPhone` | `null`/empty, or matches `^\+?[\d\s().-]+$` with 10–15 digits | `Enter a phone number with 10–15 digits; a country code is optional.` |

Empty or whitespace-only contact strings are stored as `null`.

---

## 6. Endpoint summary

| # | Method | Path | Purpose | Auth | Requirement | Frontend consumer | Backend / DB operation |
|---|---|---|---|---|---|---|---|
| 0 | GET | `/health` | Is the server up? | none | — | dev only | none |
| 1 | GET | `/me` | Current user's profile | Bearer | REQ-02.4 | Profile tab (`index.tsx:293-306`) | `select` own row from `profiles` |
| 2 | GET | `/categories` | Category list | Bearer | REQ-05.2 | optional; see §6.1 | `select` from `categories` order by `sort_order` |
| 3 | GET | `/meetup-locations` | Meetup location list | Bearer | REQ-07 input | optional; see §6.1 | `select` from `meetup_locations` |
| 4 | GET | `/listings` | Browse, search and filter Available listings | Bearer | REQ-03, 04, 05 | Home → Available Items (`index.tsx:220-281`) | `select` from view `listing_details` where `status='Available'` (+ search/category) |
| 5 | GET | `/listings/:id` | One listing | Bearer | REQ-06 | Listing Details (`ListingDetails.tsx`) | `select` one row from `listing_details` |
| 6 | GET | `/me/listings` | My listings, Available + Sold | Bearer | REQ-08.1, 09.1, 10.1, 10.5 | My Listings (`MyListings.tsx`, `index.tsx:152-180`) | `select` from `listing_details` where `seller_id = me` |
| 7 | POST | `/listings` | Create a listing | Bearer | REQ-07 | Create tab (`ListingForm.tsx` → `save()`, `index.tsx:98-110`) | `insert` into `listings` + rpc `replace_listing_images` |
| 8 | PUT | `/listings/:id` | Replace a listing's editable fields | Bearer, owner | REQ-08 | Edit screen (`index.tsx:93-97`) | `update listings` + rpc `replace_listing_images` |
| 9 | PATCH | `/listings/:id/status` | Mark as Sold | Bearer, owner | REQ-10 | My Listings → Mark as Sold (`index.tsx:164-173`) | `update listings set status='Sold'` |
| 10 | DELETE | `/listings/:id` | Delete a listing | Bearer, owner | REQ-09 | My Listings → Confirm Delete (`index.tsx:174-179`) | `delete from listings` (images cascade) + delete Storage files |
| 11 | POST | `/search-history` | Record one **submitted** search (FL-2) | Bearer | REQ-04.6 | Home search box, on Search key or icon tap (`index.tsx:222-233`) | `insert` into `search_history` |
| 12 | GET | `/recommendations` | AI "Suggested for You" | Bearer | REQ-11 | Home → Suggested for You (`index.tsx:282-291`) | read `search_history` → AI expansion → `select` from `listing_details` |

### 6.1 Categories and meetup locations: why the endpoints exist but the app doesn't need them yet

The frontend hard-codes both lists (`model.ts:1-3`). It uses them in the chips (`index.tsx:236`) and the form dropdowns (`ListingForm.tsx:92, 107`). **[BASELINE] To keep frontend changes minimal for Nov 30, the app keeps its constants.** The database is seeded with exactly the same strings, and a backend test asserts that `GET /categories` and `GET /meetup-locations` return them in the same order. Switching the app to load the lists from the API is a P2 improvement.

---

## 7. Endpoint details

### 0. `GET /health`

`200 {"status":"ok"}`. No auth. Used to check that the phone can reach the laptop: open `http://<laptop-IP>:3000/api/v1/health` in Safari on the iPhone.

### 1. `GET /me`

**Response `200`:**

```json
{ "id": "7f9d2c1e-...", "email": "jdoe12@students.towson.edu", "displayName": "jdoe12", "createdAt": "2026-11-17T14:00:00Z" }
```

| Field | Type |
|---|---|
| `id` | string (UUID) |
| `email` | string |
| `displayName` | string |
| `createdAt` | string (ISO) |

**Errors:** `401`. If the profile row is missing (should never happen, because the trigger creates it), return `404 NOT_FOUND`.
**Consumer:** the Profile tab shows the email and a **Log out** button (P0, REQ-12.1). Today the tab shows placeholder text at `index.tsx:300-303`.

### 2. `GET /categories` and 3. `GET /meetup-locations`

```json
// GET /categories → 200
{ "items": [ { "id": 1, "name": "Electronics" }, { "id": 2, "name": "Textbooks" } ] }

// GET /meetup-locations → 200
{ "items": [ { "id": 1, "name": "University Union", "description": null } ] }
```

| Field | Type |
|---|---|
| `items[].id` | integer |
| `items[].name` | string (exact §5.2 value) |
| `items[].description` | string \| null (locations only) |

**Errors:** `401`, `500`.

### 4. `GET /listings` — browse, search, filter

**Established:**
- Only `Available` listings [REQ-03.1, 03.4, 04.4, 05.5, 10.4].
- Keyword search on title or description [REQ-04.3].
- Category filter, alone or combined with search [REQ-05.3-4].
- A clearable filter [REQ-05.6].
- An empty-state message [REQ-03.6, 04.7, 05.7].

**Query parameters:**

| Param | Type | Required | Notes |
|---|---|---|---|
| `q` | string | no | Trimmed. If empty, it is ignored (browse mode, REQ-04.2). Case-insensitive substring match on `title` **or** `description` [REQ-04.3]. Max 200 chars. |
| `category` | string enum | no | One of the §5.2 categories. Omit for "All". Invalid → `400`. |
| `limit` | integer | no | Default 50, max 100. **No pagination for Nov 30** [BASELINE]. |

**Sort:** `createdAt` newest first.

**Response `200`:**

```json
{ "items": [ /* Listing objects (§5.1), all with status "Available" */ ] }
```

An empty result is `200` with `"items": []`. The frontend shows its existing "No listings found / Try another search or category." empty state (`index.tsx:262-269`). The "{n} items" label uses `items.length` (`index.tsx:260`).

**Errors:** `400 VALIDATION_ERROR` (bad `category`/`limit`), `401`, `500`. On any error the frontend shows "Couldn't load listings. Pull to retry." (REQ-03.6, new small text).

**When the frontend calls this endpoint [FL-2]:**

| Event | `GET /listings` call | `POST /search-history`? |
|---|---|---|
| Home first opens / pull-to-refresh | `q` = last submitted query (empty at first), current `category` | **No** |
| Student types in the search box | **None.** The grid keeps showing the last results. | **No** |
| Student presses the keyboard **Search** key (`onSubmitEditing`), or taps the search icon | `q` = trimmed box text, current `category` | **Yes**, if the trimmed text is 2+ characters (§9) |
| Student submits an empty box | No `q` (browse mode, REQ-04.2) | **No** |
| Student taps a category chip (including "All") | `q` = **last submitted** query, new `category` | **No** |

**Frontend change (no visual change):**
- Today the feed is `useMemo(() => availableListings(listings, category, search))` over local state (`index.tsx:54-57`). It filters on every keystroke. **That live filtering is removed.**
- Results come from `GET /listings` and render in the existing `ListingCard` grid.
- A new state variable `submittedQuery` holds the last submitted search. The existing `search` state only holds the text being typed (`index.tsx:44`, `229-230`).
- The existing search icon (`index.tsx:223`) is wrapped in a `Pressable` so tapping it submits. It looks the same.
- Note: on iPhone, tapping the clear (✕) button (`clearButtonMode`, `index.tsx:232`) only empties the box. Results update the next time the student submits.
- Note [discrepancy]: the current client search also matches the category name (`model.ts:73`). REQ-04.3 says title or description, so this contract follows the requirement.

**Backend operation:** query view `listing_details` with `.eq('status','Available')`, then `.eq('category', category)` if given, then `.or('title.ilike.%q%,description.ilike.%q%')` if `q` is given.
- **Security:** before building the `.or()` filter, strip the characters `, ( ) % _ \ *` from `q`. They have special meaning in that filter syntax.
- **`GET /listings` never records search history.** Recording happens only through endpoint 11, which the frontend calls only for submitted searches (§9).

### 5. `GET /listings/:id` — listing details

**Visibility [REQ-06.6, REQ-10.5]:**
- An `Available` listing → any logged-in user.
- A `Sold` listing → **only its owner**, who can view it from My Listings.
- Anyone else gets `404 NOT_FOUND` with the message "This listing is no longer available."
- RLS produces this behavior automatically (`database-specification.md` §5).

**Response `200`:** one Listing (§5.1).
**Errors:** `400` (`:id` is not a positive integer, §3), `401`, `404`.

**About integer IDs [FINAL D11]:** sequential IDs can be guessed (`/listings/41`, `/listings/43`…). That is safe here, because every endpoint requires login, and RLS returns a Sold listing only to its owner. Anyone else gets the same `404` as for an ID that doesn't exist. Nothing about the listing leaks.

**Visible side effect, acknowledged:** `ListingDetails.tsx:42` shows "Sample listing with fictional contact details" only when `id` starts with `demo-`. Real listings, including seeded ones, now have integer IDs, so the hint appears **only in mock mode** (`EXPO_PUBLIC_USE_MOCK_API=true`, which keeps the `demo-` IDs from `mock-data.ts`). The frontend code is unchanged. Seeded demo listings in the real database use fictional `example.com` contacts, which the demo script should mention.

**Frontend use [BASELINE, P1]:**
1. Details opens instantly from the list object (no change to `index.tsx:140-145`).
2. It then calls this endpoint in the background.
3. If the result is `404`, it shows "This listing is no longer available" and a back button (UC-06 alternate path).

### 6. `GET /me/listings` — My Listings

**Established [REQ-10.5]:** Sold listings stay in the owner's history. This endpoint must therefore return **both** statuses, and it cannot be derived from `GET /listings`.

**Query:** optional `status=Available|Sold`. Default: both. Sorted newest first.
**Response `200`:** `{ "items": [ /* Listing objects, any status, all owned by the caller */ ] }`
**Errors:** `401`, `500`.
**Replaces:** `const mine = listings.filter(item => item.sellerId === MOCK_USER_ID)` (`index.tsx:58`).

### 7. `POST /listings` — create

**Established [REQ-07]:** required fields, the contact rule, price validation, owner = caller, initial status Available, success confirmation.

**Request:** a `ListingInput` (§5.3). The photos must already be uploaded (§8).

**Photo rule [FL-1]:** on create, **every** `images` entry must be a new upload in the caller's Storage folder that exists (§8.3, rule A). A create with zero valid photos is always rejected. A listing is never saved without a photo, even if the frontend has a bug.

**Server sets:** `id`, `sellerId = req.user.id`, `status = "Available"`, `createdAt`, `updatedAt`.

**Response `201 Created`:** the full Listing (§5.1).

**Errors:**

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | With `fields` (§5.4). This includes `fields.images` for: no photos; more than 8; a local URI (`file://`, `ph://`); a non-Storage or other-user URL; an upload that doesn't exist in Storage. |
| 401 | `UNAUTHENTICATED` | |
| 500 | `INTERNAL` | If the image insert fails after the listing insert, Express deletes the new listing before returning `500`. This avoids a listing with no photos. |

**Frontend change:**
- `save()` (`index.tsx:92-114`) becomes `async`. On success it prepends the **returned** listing (instead of building `local-${Date.now()}` at line 101), shows the existing notice, and goes to My Listings as it does today.
- `ListingForm.submit()` (`ListingForm.tsx:75-85`) must reset `saving.current = false` when saving fails (audit gap: line 83 never resets).
- Server `fields` errors go into `setErrors`.

### 8. `PUT /listings/:id` — edit

**Established [REQ-08]:** pre-filled form, the same validation as create, an ownership check, success confirmation, and rejection of unauthorized changes.

**Request:** the **full** `ListingInput`. **Full replacement:** an omitted or `null` `contactEmail`/`contactPhone` **clears** that contact.
- Why: the frontend represents a cleared contact as `undefined` (`model.ts:65-66`), and `JSON.stringify` drops `undefined` keys.
- A partial-merge `PATCH` would silently keep the old value [CODE, audit D2].

**Server preserves:** `id`, `sellerId`, `status`, `createdAt`. The server sets `updatedAt`.

**Sold listings [FL-3]:**
- The owner **may edit** a listing whose status is `Sold`. The "Edit Listing" button is already shown for every owned listing (`MyListings.tsx:26`).
- **The edit never changes the status.** A Sold listing stays Sold (`tests/listings.test.cjs:66-72`).
- Any `status` field in the request body is ignored. The `UPDATE` statement never includes the `status` column.
- The database trigger also rejects Sold → Available (database spec §4.1), as a second safety net.

**Photo rule [FL-1]:** the final `images` array must contain **1 to 4** entries. Each one is either:
- a photo **this listing already has**, kept exactly as returned by the API, including seeded Unsplash URLs (§8.3, rule B), or
- a new upload that exists in the caller's folder (rule A).

Removing every photo is rejected with `fields.images = "Add at least one photo."`.

**Response `200`:** the full updated Listing.

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Field errors, including the `images` cases listed under endpoint 7 |
| 401 | `UNAUTHENTICATED` | |
| 403 | `FORBIDDEN` | The caller is not the seller |
| 404 | `NOT_FOUND` | The listing no longer exists [UC-08 alternate path] |

**Frontend change:** the `editing` branch of `save()` (`index.tsx:93-97`) replaces the item in local state with the response.

**Backend:**
1. Load the row and its current `listing_images` (`image_url`, `storage_path`). If missing → `404`. If `seller_id` isn't the caller → `403`.
2. Validate the body (§5.4), and validate images against **this listing's current images** (§8.3).
3. Update the editable columns only. That means everything except `status`, `seller_id` and `created_at`.
4. Call `replace_listing_images` with the final URL and path arrays, in the submitted order.
5. Optionally (P1) delete Storage files for removed images that have a non-null `storage_path`. Seeded Unsplash images have no `storage_path`, so nothing is deleted for them.

### 9. `PATCH /listings/:id/status` — mark as Sold

**Established [REQ-10]:** owner only; Available → Sold; excluded from feeds, search, filters and recommendations; kept in the owner's history; confirmation or error.

**Request:**

```json
{ "status": "Sold" }
```

Only `"Sold"` is accepted. **[FL-3]** Changing a listing back to Available is not in the requirements or the UI, so it is rejected with `400`. No other endpoint can change it either. Editing a Sold listing (endpoint 8) leaves it Sold.

**Response `200`:** the full updated Listing.

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | `status` is not `"Sold"` |
| 401 / 403 / 404 | | as above |
| 409 | `ALREADY_SOLD` | The listing is already Sold [UC-10 alternate path]. The frontend refreshes My Listings. |

**Frontend change:** `onSold` (`index.tsx:164-173`) awaits this call. It updates the item from the response and keeps the existing notice "Marked as Sold. This listing is no longer in the public feed." On error it shows the error notice (REQ-10.7).

### 10. `DELETE /listings/:id`

**Established [REQ-09]:** the confirmation happens in the UI first (`MyListings.tsx:28-32`, already built); ownership check; permanent removal from feeds and the management view; success or error feedback.

**Response:** `204 No Content`.

| Status | Code | When |
|---|---|---|
| 401 / 403 | | as above |
| 404 | `NOT_FOUND` | Already deleted. **The frontend treats this as success** and removes the item. |

**Backend:**
1. **First** read the listing's `listing_images.storage_path` values. The next step's cascade removes those rows.
2. **Hard delete** the `listings` row. `listing_images` rows are removed by `ON DELETE CASCADE`.
3. Then delete the Storage files for the non-`NULL` paths, best effort. Seeded Unsplash photos have no path and are skipped. Failure here is logged and does not change the `204`.

**Frontend change:** `onDelete` (`index.tsx:174-179`) awaits the call, then removes the item and shows "Listing deleted."

### 11. `POST /search-history` — record a submitted search

**Established [REQ-04.6]:** "Record the student's query in search history for recommendations." [REQ-11.3] Recommendations read it.

**When it is called [FL-2]:** only when the student **submits** a search (keyboard Search key or search icon) with 2+ characters after trimming. The frontend sends it alongside the `GET /listings` call for the same query. It is **never** called while typing, after a pause in typing, on a category change, or on refresh.

**Request:**

```json
{ "query": "desk lamp", "category": "Dorm Supplies" }
```

| Field | Type | Required | Rule |
|---|---|---|---|
| `query` | string | yes | trimmed, 2–200 chars |
| `category` | string enum \| null | no | the category chip active **at the moment of submission**, if not "All" |

**Response `201`:** `{ "recorded": true }`. If the query is identical (case-insensitive) to the caller's previous recorded query from the last 10 minutes: `200 { "recorded": false }`. This only absorbs repeated submissions of the same search, for example pressing Search twice.
**Errors:** `400`, `401`. **The frontend ignores failures of this call.** Logging a search must never break searching.

### 12. `GET /recommendations` — AI "Suggested for You"

**Established [REQ-11]:**
- Runs only when the tab is selected, not on Home load (11.2).
- Uses recent search history (11.3).
- **Express** sends the terms to an external AI service for semantic expansion (11.4).
- Queries Available listings with the expanded terms (11.5, 11.6).
- Shows a message when there is no history or no match (11.8).
- An AI failure must not block the marketplace (11.9).

**Query:** `limit` (default 20, max 50).

**Response `200`** (always `200` unless the database itself fails):

```json
{
  "state": "ok",
  "basedOn": ["desk lamp", "textbook"],
  "expandedTerms": ["desk lamp", "lamp", "light", "led", "textbook", "book", "course", "notes"],
  "items": [ /* Listing objects, status Available */ ],
  "message": null
}
```

| Field | Type | Meaning |
|---|---|---|
| `state` | `"ok"` \| `"no_history"` \| `"no_matches"` \| `"fallback"` | `fallback` = the AI call failed or timed out, so the raw search terms were used instead (REQ-11.9) |
| `basedOn` | string[] | the recent queries used (the user's own, never anyone else's) |
| `expandedTerms` | string[] | the terms actually searched (empty on `no_history`) |
| `items` | Listing[] | the recommendations |
| `message` | string \| null | text for the UI, for example `"Search for something to get recommendations."` (`no_history`), `"No suggestions match your recent searches yet."` (`no_matches`), `"Showing results for your recent searches."` (`fallback`) |

**Errors:** `401`, `500` (database failure only). An AI-service failure is **never** an HTTP error.

**Frontend change:** replace the placeholder card (`index.tsx:282-291`):
- When `homeTab` becomes `"suggested"`, fetch this endpoint.
- Show `items` with the existing `ListingCard` grid, styled like Available Items.
- When `items` is empty, show `message` in the existing `styles.infoCard` box.
- While loading, show "Finding suggestions…".

Backend algorithm: §10.

---

## 8. Photo upload workflow

**Established [REQ-07.5]:** image uploads use Supabase Storage. **[CODE]** The picker returns local device URIs (`ListingForm.tsx:56-69`), and the first image is the cover (`ListingForm.tsx:96`).

### 8.1 Upload flow: the app uploads directly to a public-read bucket [FL-4, FINAL D7]

```
User taps "Create Listing" / "Save Changes"
  │
  ├─ 1. Client validation (validateDraft) passes, as it does today. This already requires ≥ 1 photo (model.ts:48).
  │      New client checks [FL-1]: at most 4 photos (the picker's selection limit is set to the remaining slots),
  │      each ≤ 5 MB (asset.fileSize from the picker; [VERIFY] that fileSize is reported on iPhone)
  │
  ├─ 2. For each image in draft.images, in order:
  │      • already starts with "https://"  → keep it unchanged (an existing photo of this listing,
  │                                           including seeded Unsplash URLs)
  │      • otherwise (file://, ph://, …)   → upload it:
  │          path = `${userId}/${uuid}.${ext}`       (ext from mimeType: jpg, png, webp, heic)
  │          bytes = await (await fetch(localUri)).arrayBuffer()
  │          await supabase.storage.from('listing-images').upload(path, bytes, { contentType })
  │          url  = supabase.storage.from('listing-images').getPublicUrl(path).data.publicUrl
  │      Uploads run in parallel. The original order is kept.
  │
  ├─ 3. If ANY upload failed → stop. Do not call the API (§8.2).
  │
  ├─ 4. Replace the local URIs with the public URLs (same order, so [0] stays the cover)
  │
  └─ 5. POST /listings or PUT /listings/:id with the URL array. The server re-checks everything (§8.3).
```

- **How the frontend gets a usable URL:** `getPublicUrl()` builds it locally, with no network call. The bucket is **public-read** (FL-4), so React Native's `<Image source={{ uri }}>` (`ui.tsx:17`) loads it with no auth header.
  - **Note:** `getPublicUrl()` returns a URL **even if the upload failed**. That's why the server confirms the file really exists (§8.3, rule A).
- **Who may upload or delete:** only a logged-in user, and only inside the folder named after their own user ID (`database-specification.md` §6). Viewing needs no login (§8.4).
- **Content type:** use `asset.mimeType` from the picker. That means keeping it at `ListingForm.tsx:63`, which currently discards everything except `uri` (item D4 in `frontend-implementation-audit.md`). Fall back to `image/jpeg`.
- **UUID for the file name:** use `randomUUID()` from `expo-crypto` (approved in D13). Hermes may not provide `crypto.randomUUID`. [VERIFY in Expo Go.] **Photo file names stay random UUIDs even though listing IDs are now sequential integers (D11).** That keeps public photo URLs unguessable (FL-4).
- **[VERIFY ON DAY 1, on iPhone with Expo Go (FL-5)]:**
  - That `fetch(fileUri).arrayBuffer()` works for picker URIs. Supabase's Expo guide also shows a base64 approach if it doesn't.
  - What `mimeType` and `fileSize` the iPhone picker returns. iPhones may produce HEIC, which Expo Go on iPhone displays. **Android is optional (FL-5)**, so HEIC on Android is not a Nov 30 concern.
  - **This is the riskiest integration step, so prototype it first** (team plan, Phase 1).

### 8.2 Failure handling (frontend side)

- If **any** upload fails, the frontend **does not call** create or edit, and **does not silently drop** the failed photo. It shows the error under Photos ("Couldn't upload a photo. Check your connection and try again.") and keeps the form filled in, with the local photos still selected (UC-07 alternate path).
- Re-tapping Save retries only the photos that are still local URIs.
- **The 5 MB limit and the allowed image types are enforced by Storage itself** (bucket settings, database spec §6). A too-large or wrong-type file is rejected at upload, so it shows up here as an upload failure with the message "This photo is larger than 5 MB." when the error says so.
- Files that were already uploaded stay in Storage. Cleaning up orphaned files is out of scope for Nov 30.
- Even if the frontend misbehaves (a bug, an old app version, a hand-crafted request), the API still guarantees the minimum-one-photo rule (§8.3).

### 8.3 Server image acceptance and `storage_path` [FL-1]

Express runs these checks in `backend/src/validation/listing.js` and `listingsService.js` for every create and edit. Definitions:

```
PUBLIC_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/listing-images/`
OWN_PREFIX    = PUBLIC_PREFIX + `${req.user.id}/`
```

**Step 1: shape.** `images` must be an array of 1–4 strings with no duplicates. Otherwise → `400 fields.images` (§5.4 messages).

**Step 2: classify each entry, in order.**

| Rule | Applies to | Accepted when | Stored `image_url` | Stored `storage_path` |
|---|---|---|---|---|
| **B: keep existing** | **edit only** (`PUT`) | The string **exactly equals** one of this listing's current `listing_images.image_url` values (loaded in endpoint 8, step 1) | unchanged | **copied from the existing row**, together with its `size_bytes` (`NULL` for seeded Unsplash photos; `<userId>/<file>` for earlier uploads) |
| **A: new upload** | create and edit | 1) it starts with `OWN_PREFIX`; 2) the rest of the string matches `^[A-Za-z0-9-]+\.(jpg\|jpeg\|png\|webp\|heic\|heif)$` (no subfolders, no `..`, no query string); 3) **the file exists**: a `HEAD` request to the public URL returns `200` within 5 seconds (checks run in parallel); **and** 4) **its `Content-Length` is ≤ 5,242,880 bytes (5 MB)**, otherwise `"Each photo must be 5 MB or smaller."` | the URL as sent | the URL with `PUBLIC_PREFIX` removed, so `"<userId>/<uuid>.jpg"`. Also `size_bytes` = the `Content-Length`. |
| *anything else* | | a local URI (`file://`, `ph://`, `content://`), any other website, another user's folder, a malformed path | rejected → `400 fields.images` | — |

Rule B is checked first, so an existing photo is never re-checked or re-classified.

**Step 3: minimum-one rule.** The count is checked **after** classification, on accepted entries only. One rejected entry fails the whole request, so **a listing is never saved with zero photos or with a photo that didn't upload.** This holds even when every upload failed and the client sent `[]`, or sent URLs from failed uploads.

**Step 4: save.** Call `replace_listing_images(listing_id, urls[], paths[], sizes[])` (database spec §4.1), with `listing_id` as an integer. The three arrays line up by position. `paths[i]` and `sizes[i]` may be `NULL` (seeded photos). Position `0` is the cover.

**Where the 1–4 photo / 5 MB rule is enforced [FL-1]:**

| Layer | Enforces |
|---|---|
| Frontend validation | 1–4 photos, each ≤ 5 MB, before any upload (§8.1). The existing ≥ 1 check is at `model.ts:48`; max 4 is added. |
| Supabase Storage | Bucket `file_size_limit` = 5 MB; allowed image types (database spec §6) |
| Express | Steps 1–3 above: 1–4 entries, each existing and ≤ 5 MB |
| PostgreSQL | At most 4 images per listing (`display_order` 0–3, unique), and `size_bytes` ≤ 5 MB when known (database spec §4). The minimum of 1 is enforced by Express, because a `CHECK` can't count rows in another table. |
| Tests | All four layers are covered (team plan F-tests, A-9, D-checks, Q-2) |

**Worked example: editing a seeded demo listing.** Seed listing "Office Chair" (owned by `demo.seller`) has one Unsplash image, stored with `storage_path = NULL`.

| Owner's action in the edit form | `images` sent in `PUT` | Result |
|---|---|---|
| Changes only the price | `["https://images.unsplash.com/photo-1592789705501-…?auto=format&fit=crop&w=900&q=80"]` | Rule B (exact match) → kept with `storage_path NULL`. **Photo preserved.** ✅ |
| Adds a second photo | `[<unsplash URL>, <OWN_PREFIX>/9f1c….jpg]` | B + A → 2 photos, cover unchanged ✅ |
| Replaces the Unsplash photo | `[<OWN_PREFIX>/9f1c….jpg]` | A → 1 photo. The removed Unsplash row has no `storage_path`, so nothing is deleted in Storage ✅ |
| Removes the only photo | `[]` | `400 "Add at least one photo."` ✅ |
| Ends up with 5 photos | `[<unsplash URL>, 4 × <OWN_PREFIX>/….jpg]` | `400 "You can add up to 4 photos."` ✅ |
| Attaches an Unsplash URL to a **new** listing | `[<unsplash URL>]` | Rule B doesn't apply to create → `400` ✅ |

The frontend needs **no extra work** for this. The edit form copies `listing.images` as returned by the API (`toDraft`, `model.ts:32`). Step 2 of §8.1 leaves `https://` entries untouched, and the de-duplication at `ListingForm.tsx:63` keeps the exact strings. **Requirement:** the API must return `image_url` byte-for-byte as stored, including the Unsplash query string. [VERIFY during the A-9 test that `replace_listing_images` accepts `NULL` entries in `paths[]` when called through `supabase.rpc`.]

### 8.4 Privacy of public photos [FL-4] ⚠

The `listing-images` bucket is **public-read** to keep the class demonstration simple. As a result:

- **Anyone who has an image URL can view that image, even without a verified Towson account or any login.** That includes someone who receives a forwarded link or finds it in a screenshot or browser history.
- File names are random UUIDs, so URLs **can't be guessed or listed**. But once a URL is shared, it can't be revoked except by deleting the file.
- **Only the photo is public.** Listing text, prices, meetup locations and **seller contact information** are returned only by authenticated API endpoints (database spec §5).
- Uploading and deleting still require login, limited to the user's own folder.
- **Guidance for demo users:** avoid photos showing faces, ID cards, room numbers or documents.
  - [VERIFY] iPhone photos can carry GPS location metadata (EXIF). Check whether an uploaded test photo still contains it. If it does, stripping it (re-encoding with an image-manipulation package) is a P2 item.
- **After the class:** the production-ready alternative is a **private** bucket with short-lived **signed URLs** issued by Express. Endpoints stay the same; only the URL format and expiry change.

### 8.5 Alternative upload path (not recommended)

The app sends the files to Express as `multipart/form-data`, and Express uploads them to Storage. That adds a file-upload dependency (`multer`) and larger requests to Express, and it gives no benefit for our scope.

---

## 9. How search history is recorded

**Established:** REQ-04.6 (record the query) and REQ-11.3 (recommendations use recent history). The report's `search_history` table stores `query_text`, an optional `category_id`, and `searched_at`.

**[FL-2] Recording happens only on submission:**

1. **A search is recorded only when the student submits it:**
   - by pressing the keyboard **Search** key. The input already has `returnKeyType="search"` (`index.tsx:231`); the frontend adds `onSubmitEditing`.
   - or by tapping the search icon (`index.tsx:223`, made tappable with no visual change).
2. On submission, the frontend makes **two independent calls** with the same trimmed query:
   - `GET /listings?q=<query>&category=<chip>` to show results
   - `POST /search-history` with `{ query, category }`, only if the query is 2+ characters
3. **Nothing is recorded while typing.** There is no automatic recording after a pause or inactivity, and nothing is recorded on category changes, refreshes, or empty submissions.
4. **Changing the category chip** calls `GET /listings` with the **last submitted** query and the new category. It records nothing.
5. **`GET /listings` itself never writes anything.** A `GET` must not change data, so recording is only ever the separate `POST`.
6. The server skips the insert if the query equals (case-insensitive) the user's previous recorded query from the last 10 minutes. This handles pressing Search twice.
7. A failed `POST /search-history` is ignored by the frontend. It never blocks showing results.
8. History is private. Only the owner can read their rows (RLS), and no endpoint returns another user's history.
9. Recommendations use the user's **10 most recent distinct queries from the last 30 days** [BASELINE].

---

## 10. AI recommendation service

**Established [REQ-11.4-6, 11.9]:** Express calls an external AI service for "semantic expansion" of search terms, then queries Available listings with the expanded terms. The report calls it an "External AI Service" (UC-11 actors) and names no provider. **The provider is the OpenAI API (FL-6, §10.2).**

**Architecture (unchanged):** recent searches → OpenAI semantic keyword expansion → Express queries PostgreSQL → **only real Available listings** go back to the frontend. OpenAI only produces search *keywords*. It never invents, picks or returns listings, and it never sees listing data.

### 10.1 Algorithm [BASELINE]

1. Load the caller's recent distinct queries (§9). If there are none → `state: "no_history"`, `items: []`.
2. **AI expansion (OpenAI).** Send **only the query strings** (no user ID, email or listing data) to OpenAI. Ask for up to 15 short related search keywords as JSON, for example `{"terms": ["lamp", "desk light", "led"]}`. Use a timeout of **8 seconds**.
3. **Fallback [REQ-11.9].** On any failure, use the original queries as the terms and set `state: "fallback"`. Failures include: timeout, network error, invalid or missing `OPENAI_API_KEY` (401), rate limit or exhausted quota (429), OpenAI server error (5xx), a refusal, or output that doesn't match the schema. The endpoint still returns `200`. Express logs only the error type, never the key.
4. Clean the terms: lowercase, trim, remove duplicates, at most 20 terms of 2–40 characters each, and strip the filter-syntax characters (§7, endpoint 4).
5. Query `listing_details` for `status = 'Available'` where the title or description contains any term. **[FINAL D9]** Also **exclude the authenticated student's own listings** (`seller_id <> req.user.id`).
6. Rank by the number of matching terms, then by newest. Return the top `limit` results. If nothing matches → `state: "no_matches"`.

### 10.2 Provider: OpenAI API [FL-6]

**Final decision (FL-6):** the AI recommendation feature uses the **OpenAI API**, on the frontend lead's personal OpenAI account. The AI teammate uses a separate restricted key (D15).

| Item | Specification |
|---|---|
| SDK | The **official OpenAI JavaScript/TypeScript SDK**, npm package **`openai`**, used only in `backend/src/services/aiService.js`. Installed later with `npm install openai` inside `backend/`. **Not installed in `frontend/`.** |
| API | Responses API (`client.responses.create`) with **Structured Outputs**: a strict JSON schema `{ "terms": string[] }`, so the reply always parses. Check the exact SDK call shape against OpenAI's docs when implementing (task S-2). Don't copy it from memory. |
| Model | Read from **`OPENAI_MODEL`**. **Default: `gpt-6-luna`.** |
| Reasoning effort | `low`. Keyword expansion needs little reasoning, and lower effort is faster and cheaper. `none` is also acceptable. |
| Output cap | ~200 output tokens. 15 short keywords need far fewer. |
| Timeout / retries | 8 s client timeout, at most 1 retry. Then the fallback in §10.1 step 3. |
| Key | **`OPENAI_API_KEY`**, read from `backend/.env` only (§10.3) |

**Why `gpt-6-luna` is the default:** verified on 2026-11-16 against OpenAI's official [pricing](https://developers.openai.com/api/docs/pricing), [models](https://developers.openai.com/api/docs/models) and [deprecations](https://developers.openai.com/api/docs/deprecations) pages.

| Model | Price per 1M tokens (input / output, Standard) | Status |
|---|---|---|
| **`gpt-6-luna`** (default) | **$0.10 / $0.50** | OpenAI's recommended efficient model for "focused, high-volume tasks". Supports Structured Outputs and the Responses API. No deprecation date. |
| `gpt-5-nano` | $0.05 / $0.40 | Cheaper, but **shuts down Dec 11, 2026**. OpenAI names `gpt-6-luna` as the replacement. Not recommended. |
| `gpt-4o-mini`, `gpt-4.1-mini` | $0.15 / $0.60, $0.40 / $1.60 | **Shut down Jan 14, 2027.** Not recommended. |
| `gpt-5.6-luna` | $0.20 / $1.20 | Works, but costs twice as much |

**Estimated cost:** one recommendation call is about 300 input + 100 output tokens, roughly **$0.0001**. A thousand calls during development and the demo cost about **$0.10**. Prices and model availability change, so **re-check the three pages above before implementation and again before Nov 30.** If `gpt-6-luna` is unavailable on your account, change `OPENAI_MODEL` and nothing else.

**Provider isolation:** only `aiService.js` knows about OpenAI. Its interface is `expandTerms(queries: string[]) → Promise<string[] | null>`, where `null` means "use the fallback". Routes, the recommendation algorithm and the API response don't change if the model or provider changes.

### 10.3 OpenAI API key handling [FL-6] ⚠

The key is billed to a **personal account**, so a leak costs real money.

- **The key must never appear in:**
  - the React Native frontend (any file under `frontend/`)
  - any `EXPO_PUBLIC_*` variable. Those are bundled into the app and readable by anyone who has it.
  - any Git commit, branch, PR, or issue
  - any document, including these planning docs, the README, slides and the demo video
  - chat messages with an AI assistant
- **It lives only in `backend/.env`** on the machine that runs Express. That file is already git-ignored by the root `.gitignore` rules (`.env`, `.env.*`). `backend/.env.example` contains only `OPENAI_API_KEY=` with **no value**.
- Express never logs the key, sends it to the frontend, or includes it in error responses.
- **Recommended account settings** (OpenAI dashboard):
  - create a **project-specific key** for TU Marketplace, not an all-access personal key
  - set a **monthly spending limit** (for example $5)
  - revoke the key after the course or immediately if it's exposed
- **[FINAL D15] The AI teammate gets a separate, restricted OpenAI API key**, delivered through a **secure channel**: a password manager share or a one-time secret link, never a stored group chat, email body, doc or Git. The teammate stores it only in their own git-ignored `backend/.env`.
  - The key should be project-scoped, have its own low spending limit, and be revocable independently.
  - [VERIFY when creating it] which restriction options the OpenAI dashboard offers, for example limiting the key to the Responses endpoint.
- **Everyone else works without a key:** `aiService.js` must work without one. With `OPENAI_API_KEY` empty, it returns `null` immediately and recommendations use the fallback. All automated tests use a mocked OpenAI client (team plan, S-2) and never call OpenAI.

---

## 11. Environment variables

| File (git-ignored) | Variable | Example | Secret? |
|---|---|---|---|
| `frontend/.env` | `EXPO_PUBLIC_SUPABASE_URL` | `https://abcd1234.supabase.co` | no (public) |
| `frontend/.env` | `EXPO_PUBLIC_SUPABASE_ANON_KEY` | publishable/anon key from Project Settings → API | no (public, protected by RLS) |
| `frontend/.env` | `EXPO_PUBLIC_API_URL` | `http://192.168.1.23:3000/api/v1` | no |
| `frontend/.env` | `EXPO_PUBLIC_USE_MOCK_API` | `true` / `false` | no. Lets the frontend run on mock data before Express is ready. |
| `backend/.env` | `PORT` | `3000` | no |
| `backend/.env` | `SUPABASE_URL` | same as above | no |
| `backend/.env` | `SUPABASE_ANON_KEY` | same as above | no |
| `backend/.env` | `OPENAI_API_KEY` | *(never written anywhere except the real `backend/.env`)* | **YES. Each holder uses their own restricted key; see §10.3 and D15.** |
| `backend/.env` | `OPENAI_MODEL` | `gpt-6-luna` | no |

- Commit `frontend/.env.example` and `backend/.env.example` with placeholder values. `.gitignore` already allows `.env.example`.
- **[FINAL T5]** Secrets live only in git-ignored `.env` files. Sensitive values (the Supabase database password, OpenAI keys, demo account passwords) are transferred only through a secure channel.
- **The Supabase service-role key, the database password and `OPENAI_API_KEY` must never appear in `frontend/`, in an `EXPO_PUBLIC_*` variable, or in Git.** Under decision D1, Express doesn't need the first two.
- After changing `frontend/.env`, restart Expo with `npx expo start -c`. The `-c` clears the cache so the new values are picked up.
- **The laptop's IP changes on every Wi-Fi network**, so update `EXPO_PUBLIC_API_URL` on demo day.

---

## 12. Decision status

**There are no pending team decisions.** The final baseline is §0:
- **Finalized technical decisions:** FL-1–FL-6, D1, D2, D3, D7, D9, D11, D12, D13, D15
- **Delegated assignments:** T1, T3
- **Process and presentation choices:** T2, T4, T5, D14

Search scope (**title and description only**) is established by REQ-04.3 and was never a decision.

Earlier draft items D4, D5, D6, D8 and D10 were replaced by FL-1, FL-2, FL-3 and FL-6.

**What is still open:** only technical **[VERIFY]** checks (§12.1). These confirm *how* to implement a decision. They don't reopen it.

### 12.1 Technical verification checklist

| # | Check | Owner (role) | Section |
|---|---|---|---|
| V1 | Supabase `signUp` behavior for an already-registered email (empty `identities`) | R1 | §4 |
| V2 | A non-Towson sign-up is rejected by the profile trigger | R2 | database spec §4.1 |
| V3 | The verification email reaches a Towson inbox, and the confirmation-page link works on iPhone | R2 + R1 | §4.2 |
| V4 | `fetch(uri).arrayBuffer()` upload, `mimeType`/`fileSize`, and `expo-crypto` UUIDs in Expo Go on iPhone | R1 | §8.1 |
| V5 | `supabase.rpc('replace_listing_images', …)` accepts integer IDs and `NULL` array entries | R3 | §8.3 |
| V6 | A public URL `HEAD` request returns `Content-Length` | R3 | §8.3 |
| V7 | `security_invoker` views are available (PostgreSQL 15+) | R2 | database spec §3.7 |
| V8 | OpenAI Responses API + Structured Outputs call shape in the current `openai` SDK; `gpt-6-luna` availability and price | R4 | §10.2 |
| V9 | OpenAI key restriction options | R4 + key creator | §10.3 |
| V10 | Supabase email sending limits | R2 | database spec §11 |
| V11 | Whether uploaded iPhone photos keep GPS metadata | R1 | §8.4 |

## 13. Contract change process [BASELINE]

- This file is the single source of truth. Any change to a URL, a field name, a status code or an enum value goes through a pull request that changes this file. **Both the frontend owner and the API owner** must review it.
- Bump the version at the top of the file with each change.
- If the backend must differ from this contract, update this document first. Don't ship a silent difference.
