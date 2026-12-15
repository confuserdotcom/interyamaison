-- CON-209, ADR 0019: clients' own photos (a wall, an artwork, a drawing to make in neon) are no
-- longer public. The site reaches one only through /api/photo/<path>, which signs a five-minute
-- link with the service role. No policy is added: anon and staff cannot read or list the bucket
-- directly, and only the service role (which bypasses row-level security) writes and signs.
-- Old public addresses stored in orders, leads and saved designs are read as the site address
-- (lib/uploads/photo.ts photoRef), so nothing has to be rewritten here.
update storage.buckets set public = false where id = 'uploads';
