-- CON-353: the products bucket had rules to add and delete files but none to read them. A public
-- bucket serves each file by its address without a rule, so the shop never noticed; but listing a
-- folder and deleting a file both need one, so the contact sheet was always empty and "Retirer"
-- deleted nothing. The same people who add and remove product photos may now list them.
create policy "catalogue reads product photos" on storage.objects for select to authenticated
  using (bucket_id = 'products' and public.can('catalogue.write'));
