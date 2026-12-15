# 0019. Clients' photos: private storage, one site address, location removed

- Status: Accepted
- Date: 2026-12-15
- Decided by: the owner said yes to making client photos private (audit decision 4, 2026-12-15); the developer chose how.
- Linear: CON-209

## Context

- A client's own photo (their wall, an artwork to print, a drawing to make in neon) is uploaded by the photo page (`app/api/vision/route.ts`) into the `uploads` bucket, which was public.
- Its permanent public address then travelled everywhere: the studio link (`img=`, `upload=`), the cart, saved designs, the order line, the atelier's e-mail, the admin.
- Phone photos carry the place they were taken (GPS) in their metadata. Nothing removed it, and the photo with its location also went to the AI provider.

## Decision

1. **Location and metadata are removed on arrival.** `lib/uploads/strip.ts` re-encodes the photo with sharp (turned the way the phone meant it, same format, no metadata). This runs before the photo is stored or sent to the AI provider. A file sharp cannot read is refused. sharp moves from dev to runtime dependencies; it was already in the repo.
2. **The bucket is private** (`20261224000001_private_client_photos.sql`). No policy is added: only the service role writes and signs.
3. **One site address per photo: `/api/photo/<path>`.** It answers with a redirect to a signed link that lasts five minutes (`app/api/photo/[...path]/route.ts`). The path is the day plus a random UUID, checked against a strict pattern.
4. **Old public addresses keep working.** `lib/uploads/photo.ts` `photoRef` turns them into the site address wherever they are read: studio links, saved designs, order lines, leads and the admin. No stored row is rewritten.
5. **Order lines and leads keep only a photo the site stored.** Any other address sent by a browser is dropped.

## What this does and does not protect

- **Protected:** the bucket cannot be read or listed directly. No permanent storage address is handed out. The photo's location and phone details never leave the server.
- **Not changed:** anyone holding a photo's site address sees the photo, as before. The client has no account, and their own studio link must show their picture, so the address is the key (like `/suivi/<token>`). The path cannot be guessed.

## Options not taken

- **Signed links stored in orders and e-mails:** they expire, so an order opened next month, or a saved design, would show nothing.
- **Admin-only access with the studio showing the photo from the browser's copy:** saved designs and shared links opened on another device would lose the picture.

## Consequences

- The migration must be applied to each remote database. The code works whether or not it has been applied, because signed links also work on a public bucket. Apply it after deploying.
- e-mails carry `https://<site>/api/photo/…` instead of a storage address.
- The studio loads the picture through the redirect. Storage answers with `Access-Control-Allow-Origin: *`, so the 3D texture still loads (checked locally).
