
-- 2026-12-21 (Bea): no more videos, audio only
update storage.buckets set allowed_mime_types = array['audio/*'] where id = 'audio';
