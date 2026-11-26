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
