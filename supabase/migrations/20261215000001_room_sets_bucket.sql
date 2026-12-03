-- Room sets (the studio's furniture, baked in Blender) live in storage, not git: ADR 0003.
-- Public read: every visitor of the studio downloads them. No write policy on purpose: only the
-- service key (scripts/rooms/publish.mjs, run by the owner) uploads. Staff never upload sets from
-- the browser, so no one signed in needs to, and a stolen staff session cannot swap a room.
-- Files are named by their content hash and never overwritten, so they can be cached for a year.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('room-sets', 'room-sets', true, 10485760, array['model/gltf-binary', 'image/vnd.radiance'])
on conflict (id) do nothing;
