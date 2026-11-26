# TU Marketplace — Database Specification (Supabase PostgreSQL)

**Project:** TU Marketplace (COSC 412, Fall 2026, Team 3)
**Version:** **v2.0, final implementation baseline (2026-11-16).** The decisions are listed in `api-integration-contract.md` §0. This spec applies FL-1 (1–4 photos, 5 MB), FL-3, FL-4, FL-6, D1, D2, D3, D11 (integer listing IDs) and D12. All discrepancies in §7 are resolved.
**Authoritative specification:** Team 3 Project Report, UC-01 to UC-12 and REQ-01 to REQ-12
**Starting point:** the report's "Database Specification and Analysis" section (profiles, categories, meetup_locations, listings, listing_images, search_history, and the tentative conversations/messages tables)
**Companion documents:** [`api-integration-contract.md`](./api-integration-contract.md), [`team-implementation-plan.md`](./team-implementation-plan.md)

> **Status:** this is the **approved schema baseline**. Nothing has been run yet. The SQL is written to be pasted into the Supabase SQL Editor in the order given in §9.
>
> Tags:
> - **[REQ-xx]** = required by the report
> - **[CODE]** = matches existing frontend behavior
> - **[BASELINE]** / **[FINAL]** = approved design
> - **[VERIFY]** = a technical assumption to confirm against the current Supabase dashboard or docs while building, because Supabase changes its UI and defaults over time

---

## 1. Design goals

1. **Support UC-01 to UC-12 and nothing more.** In-app messaging (conversations, messages, Supabase Realtime) is **removed**. It was a stretch feature, and seller contact information now belongs to each listing [REQ-06.3, REQ-07.3].
2. **Match the frontend without a translation layer.** Category, condition, location and status values are stored as the exact strings in `src/listings/model.ts:1-5`.
3. **The database enforces the important rules itself** (the report: "Rules the database enforces, so bad data can't get in even if the app has a bug"). That covers the Towson email domain, non-negative price, allowed statuses and conditions, a required contact method, and ownership through RLS.
4. **Small enough to build and test in about two days.** Six tables, one view, two helper functions, three triggers.

### 1.1 Plain-language terms

| Term | Meaning |
|---|---|
| **Primary key (PK)** | The column that uniquely identifies a row, like an ID field in a Java class |
| **Foreign key (FK)** | A column that must match a PK in another table. It's how "this listing belongs to that user" is stored. |
| **`ON DELETE CASCADE`** | When the parent row is deleted, delete the child rows too |
| **`CHECK` constraint** | A rule a row must satisfy, or the insert/update is rejected |
| **Trigger** | A function the database runs automatically when a row is inserted or updated |
| **View** | A saved `SELECT` you can query like a table |
| **RLS policy** | A `WHERE` condition PostgreSQL adds automatically, based on who is logged in (`auth.uid()`) |
| **`auth.users`** | Supabase's own table of accounts. We never write to it ourselves. |

---

## 2. Entity-relationship overview

```
auth.users (Supabase-managed)
   │ 1:1  (trigger creates the profile on sign-up)
   ▼
profiles ──1:N──► listings ──1:N──► listing_images
   │                 │  ▲
   │                 │  └──N:1── categories
   │                 └─────N:1── meetup_locations
   │
   └──1:N──► search_history ──N:0..1──► categories
```

| Relationship | Type | Held by | When the parent is deleted |
|---|---|---|---|
| auth.users → profiles | 1:1 | `profiles.user_id` | profile deleted |
| profiles → listings | 1:N | `listings.seller_id` | listings deleted |
| categories → listings | 1:N | `listings.category_id` | **blocked** while listings use it |
| meetup_locations → listings | 1:N (**required**) | `listings.location_id` | **blocked** while listings use it |
| listings → listing_images | 1:N | `listing_images.listing_id` | images deleted |
| profiles → search_history | 1:N | `search_history.user_id` | searches deleted |
| categories → search_history | 0..1:N | `search_history.category_id` | category reference set to NULL |

---

## 3. Tables

### 3.1 `profiles`: one row per verified Supabase user [REQ-01, REQ-02]

| Column | Type | Null | Key / default | Notes |
|---|---|---|---|---|
| `user_id` | `uuid` | NO | PK, FK → `auth.users(id)` ON DELETE CASCADE | Same ID as the Supabase login |
| `tu_email` | `varchar(255)` | NO | UNIQUE, CHECK Towson domain | Lowercase copy of the login email [REQ-01.2] |
| `display_name` | `varchar(50)` | NO | set by trigger | Defaults to the part of the email before `@` (see discrepancy X8) |
| `created_at` | `timestamptz` | NO | `now()` | |

Passwords and the verification state live in `auth.users`, managed by Supabase. "Verified" means `auth.users.email_confirmed_at IS NOT NULL` [REQ-01.6].

### 3.2 `categories` [REQ-05.2]

| Column | Type | Null | Key / default | Notes |
|---|---|---|---|---|
| `category_id` | `serial` | NO | PK | |
| `name` | `varchar(50)` | NO | UNIQUE | Exact frontend string |
| `sort_order` | `smallint` | NO | `0` | Display order, matching `model.ts:1` |

Seed: `Electronics`, `Textbooks`, `Furniture`, `Dorm Supplies`, `Clothing`, `Other`.

### 3.3 `meetup_locations` [REQ-07 input "Selected meetup location", REQ-06.4]

| Column | Type | Null | Key / default | Notes |
|---|---|---|---|---|
| `location_id` | `serial` | NO | PK | |
| `name` | `varchar(100)` | NO | UNIQUE | Exact frontend string |
| `description` | `text` | YES | | Optional, for example "Main entrance" |
| `sort_order` | `smallint` | NO | `0` | Matches `model.ts:3` |

Seed: `University Union`, `Cook Library`, `West Village`, `Science Complex`, `College of Liberal Arts`, `SECU Arena`.

### 3.4 `listings` [REQ-03 to REQ-10]

| Column | Type | Null | Key / default | Constraint / notes |
|---|---|---|---|---|
| `listing_id` | `bigint` | NO | PK, `generated always as identity` (sequential: 1, 2, 3…) | **[FINAL D11]** The API sends it as a string (`"42"`) to match the frontend `id: string`. Clients can never choose it. |
| `seller_id` | `uuid` | NO | FK → `profiles(user_id)` ON DELETE CASCADE | Owner [REQ-07.6]. Stays a UUID because Supabase Auth user IDs are UUIDs (D11). |
| `category_id` | `integer` | NO | FK → `categories` ON DELETE RESTRICT | Required [REQ-07.2] |
| `location_id` | `integer` | NO | FK → `meetup_locations` ON DELETE RESTRICT | **Required** [REQ-07.2] |
| `title` | `varchar(100)` | NO | | not blank |
| `description` | `varchar(2000)` | NO | | **Required** [REQ-07.2], not blank |
| `price` | `numeric(8,2)` | NO | | `>= 0` [REQ-07.4] |
| `item_condition` | `varchar(20)` | NO | | IN `New`, `Like New`, `Good`, `Fair`, `Poor` |
| `contact_email` | `varchar(254)` | YES | | listing-specific [REQ-06.3, REQ-07.3]; basic email format |
| `contact_phone` | `varchar(32)` | YES | | listing-specific; 10–15 digits once formatting is removed |
| `status` | `varchar(10)` | NO | `'Available'` | IN `Available`, `Sold` [REQ-07.7, REQ-10.3] |
| `created_at` | `timestamptz` | NO | `now()` | cannot change |
| `updated_at` | `timestamptz` | NO | `now()` | set by trigger on every update |
| *(table rule)* | | | | `contact_email IS NOT NULL OR contact_phone IS NOT NULL` [REQ-07.3] |

### 3.5 `listing_images` [REQ-07.5, REQ-06.2]

| Column | Type | Null | Key / default | Notes |
|---|---|---|---|---|
| `image_id` | `bigserial` | NO | PK | |
| `listing_id` | `bigint` | NO | FK → `listings` ON DELETE CASCADE | Integer, matching `listings.listing_id` (D11) |
| `image_url` | `text` | NO | | Full public `https://` URL the app displays |
| `storage_path` | `text` | YES | | Path inside the `listing-images` bucket, for example `<userId>/<uuid>.jpg`. Used to delete the file. **NULL for seeded images hosted elsewhere** (Unsplash). Express sets it: for a new upload, it is the URL with the public bucket prefix removed. For a photo kept during an edit, it is copied from the existing row (`api-integration-contract.md` §8.3). |
| `size_bytes` | `integer` | YES | | File size from Storage (Express reads the `Content-Length`). **CHECK 1 to 5,242,880 bytes (5 MB) [FL-1].** NULL only for seeded images hosted elsewhere. |
| `display_order` | `smallint` | NO | | `0` is the cover. **0–3, so at most 4 photos [FL-1]**, unique per listing. |
| `uploaded_at` | `timestamptz` | NO | `now()` | |

### 3.6 `search_history` [REQ-04.6, REQ-11.3]

| Column | Type | Null | Key / default | Notes |
|---|---|---|---|---|
| `search_id` | `bigserial` | NO | PK | |
| `user_id` | `uuid` | NO | FK → `profiles` ON DELETE CASCADE | Owner. Private. |
| `query_text` | `varchar(200)` | NO | | What the user searched, trimmed, not blank |
| `category_id` | `integer` | YES | FK → `categories` ON DELETE SET NULL | Category chip active at the time, if any |
| `searched_at` | `timestamptz` | NO | `now()` | |

Index: `(user_id, searched_at DESC)`, so "my most recent searches" is fast. The API's recording rules are in `api-integration-contract.md` §9.

**Data sent to the AI service (FL-6):** to build recommendations, Express sends **only the `query_text` strings** of the user's recent searches to the **OpenAI API** for keyword expansion. It sends no `user_id`, email, listing data or other columns. OpenAI returns keywords only. Express then queries this database itself, so recommended listings always come from PostgreSQL (`api-integration-contract.md` §10). The database stores nothing from OpenAI. Students should know that search text goes to an outside AI service; R5 adds a line about it to the demo script.

### 3.7 View `listing_details` (the API-shaped read model)

One row per listing, with category and location names joined in and images aggregated into an ordered array. **Express reads listings only through this view.** It is declared `security_invoker = true`, so **the RLS policies of the underlying tables apply to whoever queries it.** [VERIFY: requires PostgreSQL 15+. New Supabase projects run 15 or newer.]

| View column | API field |
|---|---|
| `listing_id` (bigint) | `id` (Express converts it to a string) |
| `seller_id` (uuid) | `sellerId` |
| `title`, `description`, `price` | same |
| `category` (name) | `category` |
| `item_condition` | `condition` |
| `meetup_location` (name) | `preferredMeetupLocation` |
| `contact_email`, `contact_phone` | `contactEmail`, `contactPhone` |
| `status`, `created_at`, `updated_at` | `status`, `createdAt`, `updatedAt` |
| `images` (`text[]`, ordered by `display_order`) | `images` |

---

## 4. SQL: schema (`database/001_schema.sql`)

```sql
-- ============================================================
-- TU Marketplace schema (approved baseline v2.0). Run in the Supabase SQL Editor.
-- Listing IDs are sequential bigint identities (D11); user IDs are Supabase UUIDs.
-- ============================================================

-- ---------- profiles ----------
create table public.profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  tu_email     varchar(255) not null unique
               check (tu_email ~ '^[^@\s]+@students\.towson\.edu$'),
  display_name varchar(50)  not null,
  created_at   timestamptz  not null default now()
);

-- ---------- lookup tables ----------
create table public.categories (
  category_id serial primary key,
  name        varchar(50) not null unique,
  sort_order  smallint    not null default 0
);

create table public.meetup_locations (
  location_id serial primary key,
  name        varchar(100) not null unique,
  description text,
  sort_order  smallint     not null default 0
);

-- ---------- listings ----------
create table public.listings (
  listing_id     bigint generated always as identity primary key,           -- D11: 1, 2, 3, …
  seller_id      uuid    not null references public.profiles (user_id) on delete cascade,
  category_id    integer not null references public.categories (category_id) on delete restrict,
  location_id    integer not null references public.meetup_locations (location_id) on delete restrict,
  title          varchar(100)  not null check (length(btrim(title)) > 0),
  description    varchar(2000) not null check (length(btrim(description)) > 0),
  price          numeric(8,2)  not null check (price >= 0),
  item_condition varchar(20)   not null
                 check (item_condition in ('New', 'Like New', 'Good', 'Fair', 'Poor')),
  contact_email  varchar(254)
                 check (contact_email is null or contact_email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  contact_phone  varchar(32)
                 check (contact_phone is null
                        or length(regexp_replace(contact_phone, '\D', '', 'g')) between 10 and 15),
  status         varchar(10)   not null default 'Available'
                 check (status in ('Available', 'Sold')),
  created_at     timestamptz   not null default now(),
  updated_at     timestamptz   not null default now(),
  constraint listings_contact_required
    check (contact_email is not null or contact_phone is not null)
);

create index listings_status_created_idx on public.listings (status, created_at desc);
create index listings_seller_created_idx on public.listings (seller_id, created_at desc);

-- ---------- listing_images ----------
create table public.listing_images (
  image_id      bigserial primary key,
  listing_id    bigint   not null references public.listings (listing_id) on delete cascade,
  image_url     text     not null check (image_url ~ '^https://'),
  storage_path  text,
  size_bytes    integer  check (size_bytes is null or size_bytes between 1 and 5242880),  -- FL-1: ≤ 5 MB
  display_order smallint not null check (display_order between 0 and 3),                  -- FL-1: ≤ 4 photos
  uploaded_at   timestamptz not null default now(),
  unique (listing_id, display_order)
);

-- ---------- search_history ----------
create table public.search_history (
  search_id   bigserial primary key,
  user_id     uuid not null references public.profiles (user_id) on delete cascade,
  query_text  varchar(200) not null check (length(btrim(query_text)) > 0),
  category_id integer references public.categories (category_id) on delete set null,
  searched_at timestamptz not null default now()
);

create index search_history_user_time_idx on public.search_history (user_id, searched_at desc);
```

### 4.1 Triggers and functions (`database/001_schema.sql`, continued)

```sql
-- 1) Create a profile automatically when Supabase creates a user.
--    If the email is not @students.towson.edu, the CHECK on profiles fails,
--    the whole sign-up transaction is rolled back, and Supabase returns an error.
--    This enforces REQ-01.2 at the database level. [VERIFY during the spike that
--    signUp with a non-Towson email is rejected; Supabase reports this as a
--    generic "Database error saving new user", so the app shows its own message first.]
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, tu_email, display_name)
  values (new.id, lower(new.email), left(split_part(new.email, '@', 1), 50));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2) Keep updated_at current, and protect fields that must never change.
create function public.listings_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.listing_id <> old.listing_id
     or new.seller_id <> old.seller_id
     or new.created_at <> old.created_at then
    raise exception 'listing_id, seller_id and created_at cannot be changed';
  end if;
  -- FL-3: owners may edit Sold listings, but nothing may change Sold back to Available.
  if old.status = 'Sold' and new.status = 'Available' then
    raise exception 'A sold listing cannot be made available again';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger listings_before_update
  before update on public.listings
  for each row execute function public.listings_before_update();

-- 3) Replace a listing's images in one atomic step (used by create and edit).
--    SECURITY INVOKER means the caller's RLS policies apply.
--    FL-1 guard: 1–4 URLs. Express validates first; this is the second line of defense.
create function public.replace_listing_images(
  p_listing_id bigint,
  p_urls       text[],
  p_paths      text[]    default null,
  p_sizes      integer[] default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if coalesce(cardinality(p_urls), 0) not between 1 and 4 then
    raise exception 'A listing must have between 1 and 4 photos';
  end if;
  delete from public.listing_images where listing_id = p_listing_id;
  insert into public.listing_images (listing_id, image_url, storage_path, size_bytes, display_order)
  select p_listing_id, u.url, p_paths[u.ord], p_sizes[u.ord], (u.ord - 1)::smallint
  from unnest(p_urls) with ordinality as u(url, ord);
end;
$$;

-- 4) API-shaped read model.
create view public.listing_details
with (security_invoker = true) as
select
  l.listing_id,
  l.seller_id,
  l.title,
  l.description,
  l.price,
  c.name            as category,
  l.item_condition,
  m.name            as meetup_location,
  l.contact_email,
  l.contact_phone,
  l.status,
  l.created_at,
  l.updated_at,
  coalesce(
    array_agg(i.image_url order by i.display_order) filter (where i.image_id is not null),
    '{}'::text[]
  ) as images
from public.listings l
join public.categories       c on c.category_id = l.category_id
join public.meetup_locations m on m.location_id = l.location_id
left join public.listing_images i on i.listing_id = l.listing_id
group by l.listing_id, c.name, m.name;
```

**How the database enforces FL-1 (1–4 photos, ≤ 5 MB):**

| Rule | Database mechanism | Also enforced by |
|---|---|---|
| At most 4 photos | `display_order between 0 and 3` plus `unique (listing_id, display_order)`, so a 5th row is impossible | Frontend, Express |
| At least 1 photo | `replace_listing_images` rejects 0 URLs (and more than 4). A plain `CHECK` can't count rows in another table, so a direct insert of a listing without images is only prevented because **Express always creates the listing and calls `replace_listing_images` together**, rolling back the listing if that fails (API contract endpoint 7). | Frontend, Express |
| Each photo ≤ 5 MB | `size_bytes between 1 and 5242880` (NULL only for seeded external images) | Storage bucket limit, frontend, Express |

**Editing Sold listings (FL-3):** the `listings_update_own` policy (§5) allows the owner to update a Sold row. The trigger above lets every field change except `listing_id`, `seller_id`, `created_at`, and the status going back from Sold to Available. Express also never includes `status` in an edit's `UPDATE`.

---

## 5. Row-Level Security (`database/002_rls.sql`)

**Goal:** even if someone uses the public anon key outside our app, they can only see what a logged-in student should see, and they can only change their own rows [REQ-08.5, REQ-09.3, REQ-10.2]. Express also checks ownership and returns clear `403`/`404` errors. RLS is the second line of defense.

`auth.uid()` returns the user ID inside the caller's token. Wrapping it as `(select auth.uid())` is Supabase's recommended form for performance.

```sql
alter table public.profiles         enable row level security;
alter table public.categories       enable row level security;
alter table public.meetup_locations enable row level security;
alter table public.listings         enable row level security;
alter table public.listing_images   enable row level security;
alter table public.search_history   enable row level security;

-- profiles: a user sees and edits only their own profile
create policy "profiles_select_own" on public.profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- (no insert policy: rows are created only by the security-definer trigger)

-- lookups: readable by any logged-in user, writable by nobody through the API
create policy "categories_select" on public.categories
  for select to authenticated using (true);
create policy "meetup_locations_select" on public.meetup_locations
  for select to authenticated using (true);

-- listings
create policy "listings_select_available_or_own" on public.listings
  for select to authenticated
  using (status = 'Available' or seller_id = (select auth.uid()));       -- REQ-03.4, REQ-10.4/10.5
create policy "listings_insert_own" on public.listings
  for insert to authenticated
  with check (seller_id = (select auth.uid()) and status = 'Available');  -- REQ-07.6/07.7
create policy "listings_update_own" on public.listings
  for update to authenticated
  using (seller_id = (select auth.uid()))
  with check (seller_id = (select auth.uid()));                           -- REQ-08.5, REQ-10.2
create policy "listings_delete_own" on public.listings
  for delete to authenticated
  using (seller_id = (select auth.uid()));                                -- REQ-09.3

-- listing_images: visible when the parent listing is visible; writable by its owner
create policy "listing_images_select" on public.listing_images
  for select to authenticated
  using (exists (select 1 from public.listings l where l.listing_id = listing_images.listing_id));
create policy "listing_images_insert_own" on public.listing_images
  for insert to authenticated
  with check (exists (select 1 from public.listings l
                      where l.listing_id = listing_images.listing_id
                        and l.seller_id = (select auth.uid())));
create policy "listing_images_delete_own" on public.listing_images
  for delete to authenticated
  using (exists (select 1 from public.listings l
                 where l.listing_id = listing_images.listing_id
                   and l.seller_id = (select auth.uid())));

-- search_history: completely private
create policy "search_history_select_own" on public.search_history
  for select to authenticated using (user_id = (select auth.uid()));
create policy "search_history_insert_own" on public.search_history
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "search_history_delete_own" on public.search_history
  for delete to authenticated using (user_id = (select auth.uid()));
```

**There are no policies for the `anon` role.** Logged-out users can read nothing. That matches the requirements, which all require login.

---

## 6. Supabase Storage (`database/003_storage.sql`)

| Setting | Value | Reason |
|---|---|---|
| Bucket ID | `listing-images` | |
| Public | **yes** [FL-4] | Simplest option for the class demo: `<Image>` in React Native can't send auth headers. Object names are random UUIDs. **See the privacy warning below.** |
| File size limit | **5 MB** [FL-1] | Enforced by Storage at upload time. Phone photos at `quality: 0.85` (`ListingForm.tsx:61`) are usually smaller. |
| Allowed MIME types | `image/jpeg`, `image/png`, `image/webp`, `image/heic`, `image/heif` | iPhone formats |
| Folder rule | first folder = the uploader's user ID: `<userId>/<uuid>.jpg` | Enforced by the policies below |

```sql
-- Create the bucket (or use Dashboard → Storage → New bucket with the same settings). [VERIFY column names]
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images', 'listing-images', true, 5242880,
        array['image/jpeg','image/png','image/webp','image/heic','image/heif']);

-- Logged-in users may upload only into their own folder.
create policy "listing_images_upload_own_folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'listing-images'
              and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ...and delete only their own files (used when a listing is deleted or a photo removed).
create policy "listing_images_delete_own_folder" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-images'
         and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Reading needs no policy because the bucket is public.
```

The database stores **both** the public URL (what the app displays) and the storage path (what Express needs to delete the file) in `listing_images`.

> ⚠ **Privacy consequence of the public bucket (FL-4).** Anyone who has an image URL can view that image **without a verified Towson account or any login**. URLs can't be guessed or listed, because file names are random UUIDs and listing the bucket requires a policy we don't create. But a URL that is shared or forwarded stays viewable until the file is deleted.
>
> RLS still protects every **table**, so listing text, prices and seller contact details are not public. Only the photo files are.
>
> **The team accepted this trade-off (FL-4, final).** After the class, the upgrade path is a private bucket with signed URLs. Full explanation: `api-integration-contract.md` §8.4.

---

## 7. Discrepancies between the requirements and the report's database design

The report's REQ/UC sections are authoritative. This is how each conflict is resolved here:

| # | Report's database / class design says | Requirements / frontend say | Resolution in this spec |
|---|---|---|---|
| X1 | `status`: `AVAILABLE`, `RESERVED`, or `SOLD` | REQ-07.7 and REQ-10 mention only Available and Sold. The UI has only these two (`model.ts:5`). | **`RESERVED` removed.** Values: `Available`, `Sold`. |
| X2 | Uppercase codes: `NEW`, `LIKE_NEW`, `AVAILABLE`, … | The frontend uses display strings: `Like New`, `Available` (`model.ts:2, 5`) | **Resolved (D12):** store the exact display strings. No mapping code needed. |
| X3 | `listings.listing_id SERIAL` (DB table) vs. `listingId: UUID` (class diagram) | The frontend treats IDs as strings | **Resolved (D11):** sequential integer IDs (`bigint` identity, the modern form of the report's `SERIAL`), sent by the API as strings. User IDs stay UUIDs (Supabase Auth). Sequential IDs are guessable, but RLS plus login make that harmless (API contract endpoint 5). |
| X4 | `listings.description` "Optional" | REQ-07.2 requires a description. The UI requires it too (`model.ts:41`). | **NOT NULL**, not blank |
| X5 | `listings.location_id` "Optional", set to NULL if the location is deleted | REQ-07.2 requires a meetup location. REQ-06.4 displays it. | **NOT NULL**, ON DELETE RESTRICT |
| X6 | Seller contact in `profiles.phone` and `profiles.contact_pref` | REQ-06.3 and REQ-07.3: contact info is entered per listing (email, phone, or both) | **`contact_email` and `contact_phone` on `listings`**, with an at-least-one CHECK. `profiles.phone` and `contact_pref` removed. |
| X7 | `contact_pref` default `IN_APP_MESSAGE`; `conversations` and `messages` tables; Supabase Realtime | Messaging is a stretch feature and **not required** | **Removed** |
| X8 | `profiles.display_name` "Required" | REQ-01's registration inputs are only email and password | Still NOT NULL, but **filled automatically** from the part of the email before `@`. No extra form field needed. |
| X9 | Separate `Item` class (1:1 with `Listing`) holding name, condition, category. The definition in the report is cut off ("Item: The"). | The DB tables and the UI keep these on the listing | **No `items` table.** `item_condition` and `category_id` live on `listings`, as in the report's own table design. |
| X10 | `MeetupLocation` class with `type`, `campusLocation`, `customAddress` | The UI offers six fixed campus locations (`model.ts:3`). The report says the buyer and seller can change the location after contact. | **Simple lookup table** (name, description). No custom addresses. |
| X11 | `User` class: `contactInfo`, `isVerified`, `profileImageUrl`, `joinDate`; operations such as `editProfile`, `viewProfile` | No requirement covers profile editing or pictures | Not stored. "Verified" comes from `auth.users.email_confirmed_at`. `created_at` is the join date. |
| X12 | `listing_images` (0..* per listing) | REQ-07 inputs: images "if provided". REQ-07.5 only "allow[s] image uploads". The **existing UI requires ≥ 1 photo** (`model.ts:48`). | **Resolved (FL-1, final):** **1–4 photos per listing, each ≤ 5 MB.** This is a deliberate project rule that the team accepted, stricter than REQ-07. It is enforced by the frontend, Express, the database (`display_order` 0–3, `size_bytes` ≤ 5 MB, the guard in `replace_listing_images`), the Storage bucket limit, and tests (§4, §10). |
| X13 | `listing_images.image_url` "Path in Supabase Storage" (a path or a URL?) | The app needs a loadable URL | Store **both** `image_url` (full public URL) and `storage_path` |
| X14 | `search_history.category_id` ON DELETE "Blocked" | — | ON DELETE **SET NULL**. Deleting a category shouldn't depend on old searches. Categories are fixed anyway. |
| X15 | Search scope not stated in the DB section | REQ-04.3: "titles or descriptions". The frontend also matches the category name (`model.ts:73`). | Server searches **title and description**, as REQ-04.3 requires. Searches run and are recorded only when the student submits them (FL-2). |
| X16 | Relationship "profiles to listings: listings deleted" | REQ-09 hard delete | Kept: hard delete with cascading images. Sold listings are not deleted, just status = Sold (as the report says). |
| X17 | The DB section says "Supabase Auth for login and Towson email verification" without saying how the domain is enforced | REQ-01.2: accept only `@students.towson.edu` | Enforced by the `profiles` CHECK plus the sign-up trigger (§4.1) **and** the app's form validation |

---

## 8. Requirement traceability

| Requirement | Tables / objects | Enforced where |
|---|---|---|
| REQ-01 Register | `auth.users`, `profiles`, trigger `handle_new_user` | Supabase Auth (verification email, duplicates); domain CHECK; app validation |
| REQ-02 Log in | `auth.users` | Supabase Auth ("Confirm email" setting on) |
| REQ-03 Browse | `listing_details`, `listings` | RLS select policy; API filter `status='Available'` |
| REQ-04 Search | `listing_details`, `search_history` | API query; `search_history` insert policy |
| REQ-05 Filter | `categories`, `listings.category_id` | FK + API |
| REQ-06 Details | `listing_details` (includes contacts + location) | RLS (Sold visible only to the owner) |
| REQ-07 Create | `listings`, `listing_images`, Storage bucket | CHECKs, contact rule, insert policy, storage folder policy |
| REQ-08 Edit | `listings`, `replace_listing_images` | update policy (also for Sold listings, FL-3); immutable-field trigger; seeded photos kept through `storage_path` NULL |
| REQ-09 Delete | `listings` (cascade to `listing_images`) | delete policy |
| REQ-10 Mark Sold | `listings.status` | CHECK; update policy; trigger blocks Sold → Available |
| REQ-11 Recommendations | `search_history`, `listing_details` | select-own policy; API filters Available; only query text is sent to OpenAI (FL-6) |
| REQ-12 Log out | (none) | Supabase Auth |

---

## 9. Seed data and run order

Put the SQL in files under `database/` and run them **in this order** in the SQL Editor:

| File | Contents |
|---|---|
| `001_schema.sql` | §4 and §4.1 |
| `002_rls.sql` | §5 |
| `003_storage.sql` | §6 |
| `004_seed_lookups.sql` | categories + meetup locations (below) |
| `005_seed_demo.sql` | demo listings (below), run **after** creating the demo users |
| `tests/rls_checks.sql` | manual RLS checks (§10) |

```sql
-- 004_seed_lookups.sql
insert into public.categories (name, sort_order) values
  ('Electronics', 1), ('Textbooks', 2), ('Furniture', 3),
  ('Dorm Supplies', 4), ('Clothing', 5), ('Other', 6);

insert into public.meetup_locations (name, sort_order) values
  ('University Union', 1), ('Cook Library', 2), ('West Village', 3),
  ('Science Complex', 4), ('College of Liberal Arts', 5), ('SECU Arena', 6);
```

**Demo users (pre-confirmed backup accounts, D14):** create three users in **Dashboard → Authentication → Users → Add user**, ticking "Auto Confirm User", with fictional Towson-format addresses:
- `demo.seller@students.towson.edu` owns listings 1, 5 and 6, like `MOCK_USER_ID`
- `demo.other@students.towson.edu` owns listings 2, 3 and 4
- `demo.buyer@students.towson.edu` owns none, which suits the recommendations demo (D9)

No email is actually sent [VERIFY]. The trigger creates their profiles. A **real Towson registration** is also prepared for the live sign-up (D14); the presentation order is chosen during rehearsals.

`005_seed_demo.sql` inserts listings equivalent to `frontend/src/listings/mock-data.ts`. That's six listings, one Sold, with email-only, phone-only and both kinds of contact. **Listing IDs are assigned by the database (D11). The seed never specifies them.** The seed runs as the database owner, so RLS doesn't block it. [VERIFY by running it on a fresh project.]

```sql
-- 005_seed_demo.sql  (run after creating the three demo users)
with src (ord, owner_email, title, description, price, category, cond, location,
          email, phone, status, created_at, photos) as (
  values
  (1, 'demo.seller@students.towson.edu', 'Study Laptop', 'Works great for coursework. Charging cable included.',
      240, 'Electronics', 'Good', 'University Union', 'demo.seller@example.com', null, 'Available',
      '2026-11-01T12:00:00Z'::timestamptz, array['photo-1496181133206-80ce9b88a853','photo-1517336714731-489689fd1ca8']),
  (2, 'demo.other@students.towson.edu', 'Desk Lamp', 'Desk lamp for late-night studying.',
      15, 'Dorm Supplies', 'Like New', 'Cook Library', null, '202-555-0102', 'Available',
      '2026-11-02T12:00:00Z'::timestamptz, array['photo-1507473885765-e6ed057f782c']),
  (3, 'demo.other@students.towson.edu', 'Course Textbooks', 'Clean pages with a few highlighted sections.',
      25, 'Textbooks', 'Good', 'College of Liberal Arts', 'books.demo@example.com', '202-555-0103', 'Available',
      '2026-11-03T12:00:00Z'::timestamptz, array['photo-1544947950-fa07a98d237f']),
  (4, 'demo.other@students.towson.edu', 'Dorm Plant', 'Potted plant for your dorm. Pickup on campus.',
      10, 'Dorm Supplies', 'Good', 'West Village', 'plant.demo@example.com', null, 'Available',
      '2026-11-03T13:00:00Z'::timestamptz, array['photo-1416879595882-3373a0480b5b']),
  (5, 'demo.seller@students.towson.edu', 'Office Chair', 'Comfortable chair, no tears.',
      30, 'Furniture', 'Good', 'Science Complex', 'demo.seller@example.com', null, 'Available',
      '2026-11-04T12:00:00Z'::timestamptz, array['photo-1592789705501-f9ae4278a3c9']),
  (6, 'demo.seller@students.towson.edu', 'Campus Hoodie', 'Size medium, barely worn.',
      20, 'Clothing', 'Like New', 'SECU Arena', null, '202-555-0101', 'Sold',
      '2026-11-01T10:00:00Z'::timestamptz, array['photo-1556821840-3a63f95609a7'])
),
ins as (
  insert into public.listings (seller_id, category_id, location_id, title, description, price,
                               item_condition, contact_email, contact_phone, status, created_at, updated_at)
  select p.user_id, c.category_id, m.location_id, s.title, s.description, s.price,
         s.cond, s.email, s.phone, s.status, s.created_at, s.created_at
  from src s
  join public.profiles         p on p.tu_email = s.owner_email
  join public.categories       c on c.name = s.category
  join public.meetup_locations m on m.name = s.location
  order by s.ord
  returning listing_id, title             -- integer IDs generated here (D11)
)
insert into public.listing_images (listing_id, image_url, storage_path, size_bytes, display_order)
select ins.listing_id,
       'https://images.unsplash.com/' || ph.photo || '?auto=format&fit=crop&w=900&q=80',
       null, null,                         -- external seed images: no Storage path or size
       (ph.ord - 1)::smallint
from ins
join src s on s.title = ins.title
cross join lateral unnest(s.photos) with ordinality as ph(photo, ord);
```

The image URLs are exactly the ones `mock-data.ts:4` builds, so editing a seeded listing keeps its photo (API contract §8.3, rule B).

**Transfer demo passwords only through a secure channel (T5), never in Git or docs.**

---

## 10. How to test the database on its own

In the SQL Editor, you can act as a specific logged-in user inside a transaction. [VERIFY: newer dashboards also offer a "Run as role/user" selector.]

```sql
begin;
  set local role authenticated;
  select set_config('request.jwt.claims',
         json_build_object('sub', '<demo.buyer user_id>', 'role', 'authenticated')::text, true);

  -- Expect: only Available listings plus the buyer's own
  select listing_id, status, seller_id from public.listing_details;

  -- Expect: 0 rows updated (the buyer doesn't own it)
  update public.listings set price = 1 where seller_id <> '<demo.buyer user_id>';

  -- Expect: error (seller_id must equal auth.uid())
  insert into public.listings (seller_id, category_id, location_id, title, description, price,
                               item_condition, contact_email)
  values ('<demo.seller user_id>', 1, 1, 'x', 'y', 1, 'Good', 'a@b.co');
rollback;
```

**Acceptance checks** (each must pass before handing off):

1. A non-Towson address can't sign up. A Towson address gets a profile row.
2. A buyer can't see another user's Sold listing, can't update or delete it, and can't read other users' `search_history`.
3. A seller can see their own Sold listing.
4. `price = -1`, `status = 'Reserved'`, `item_condition = 'like new'` and a listing with no contact are all rejected.
5. Changing `seller_id`, or Sold → Available, is rejected. **Editing the title or price of your own Sold listing succeeds, and it stays Sold** (FL-3).
6. `select public.replace_listing_images(<seeded listing id>, array['<its Unsplash URL>'], array[null]::text[], array[null]::integer[]);`, run as the owner with an **integer** listing ID, keeps the image with `storage_path` and `size_bytes` NULL. This is the database side of preserving seeded photos on edit.
7. Uploading to `listing-images/<other user id>/x.jpg` is rejected. Uploading to your own folder works, and the public URL opens in a browser **without logging in** (expected under FL-4). **A file over 5 MB is rejected by the bucket.**
8. `select * from listing_details` returns `images` in `display_order`.
9. **FL-1 limits:**
   - inserting a 5th image (`display_order = 4`) is rejected
   - `replace_listing_images(<id>, array[]::text[])` and a call with 5 URLs both raise "between 1 and 4 photos"
   - `size_bytes = 5242881` is rejected
10. **D11 IDs:** seeded listings get sequential integer IDs. An insert that supplies `listing_id` explicitly is rejected (`generated always`). `listing_images.listing_id` accepts only existing integer IDs.

---

## 11. Supabase project settings checklist [VERIFY names in the current dashboard]

| Setting | Value |
|---|---|
| Authentication → Providers → Email | Enabled; **Confirm email ON** [REQ-01.5-6, REQ-02.3] |
| Password minimum length | 8 [FINAL D2] |
| URL Configuration → Site URL | The simple email-verification confirmation page ("Email verified — return to TU Marketplace and log in") [FINAL D3] |
| Email sending (SMTP) | **Risk:** Supabase's built-in email service has historically had a very low hourly limit and may only deliver to addresses of members of the Supabase organization. Check the current limits on day 1. If they block us: (a) add teammates as organization members, (b) configure a free custom SMTP provider, or (c) for the demo, also have pre-created confirmed accounts. Towson's mail filtering may also delay messages, so test early with a real `@students.towson.edu` inbox. |
| Project region | Closest US East region |
| Database password / service-role key | Transferred only through a secure channel (T5). **Not used by the app or Express** (D1: Express forwards the student's JWT). |
| OpenAI API key (not a Supabase setting) | **Never stored in Supabase**, in SQL files, or in `database/`. It lives only in `backend/.env` (`api-integration-contract.md` §10.3). |
