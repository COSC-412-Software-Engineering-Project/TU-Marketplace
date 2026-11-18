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
