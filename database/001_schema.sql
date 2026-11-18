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
