-- ===========================================================================
-- 147_video_covers_bucket.sql
--
-- Private storage bucket for the cover pictures of the Videos folder
-- (tools/whitepapers-strategies.html, 2026-12-31).
--
-- An editor picks a picture for a video. The page cuts it to 640 x 360 and
-- uploads it here as a JPEG, under a new name each time (never an overwrite),
-- and stores only that name on the video (`cover`) in documents_state. A
-- reader gets a one-hour signed link.
--
--   • READ   : signed-in staff. The bucket is private, like clock-image (116).
--   • WRITE  : dev/admin only (is_writer()), the people who can save the list.
--              Insert and delete; there is no update, because nothing is
--              overwritten.
--   • LIMITS : 1 MB a file, JPEG only (the page sends one 640 x 360 JPEG).
--
-- Additive: one bucket and its three policies, nothing else. Safe to run twice.
-- ===========================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('video-covers', 'video-covers', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "video-covers authenticated read" on storage.objects;
drop policy if exists "video-covers writer insert"      on storage.objects;
drop policy if exists "video-covers writer delete"      on storage.objects;

create policy "video-covers authenticated read"
  on storage.objects for select to authenticated
  using ( bucket_id = 'video-covers' );

create policy "video-covers writer insert"
  on storage.objects for insert to authenticated
  with check ( bucket_id = 'video-covers' and public.is_writer() );

create policy "video-covers writer delete"
  on storage.objects for delete to authenticated
  using ( bucket_id = 'video-covers' and public.is_writer() );
