# 0035. Clients' review photos: private until approved, a clean public copy after; the review ask stays off until the owner says yes

- Status: Accepted
- Date: 2026-12-22
- Decided by: the developer, inside what CON-387 asks. Switching the automatic ask on for real clients is the owner's call (AGENTS.md).
- Linear: CON-387

## Context

Reviews already exist (`20261201000001_reviews.sql`): a client whose order was delivered writes stars, a sentence and whether it may be published, on their private link (`/suivi/<token>`). The manager approves, hides or answers it in the admin, and the home page shows the approved ones. Three things CON-387 asks were missing:

1. **A photo from the client's home**, the most convincing proof, without exposing that home before the atelier has looked at it, and without the GPS position every phone writes into a photo.
2. **A typo fixed by the atelier**, with the client's own words kept and every change logged.
3. **Reviews on the product page**, and a product's JSON-LD rating from real, approved reviews of that product only.

The automation that asks for a review (`review_request`) was switched on by default in the database. If the e-mail key or WhatsApp is set, it would write to real clients. AGENTS.md says that sending to real clients needs the owner's yes.

## Decision

### Photos (`20261231000087_review_photos.sql`)

1. **One optional photo per review.** It is sent with the review form, shrunk in the browser (1600 px, so a phone photo fits the 4 MB server-action limit). The server reads the first bytes to check the type (JPEG, PNG or WebP only, 6 MB at most), then re-encodes it with sharp: turned upright, 1600 px at most, WebP, **with no metadata** (no GPS, no phone model). A file sharp cannot read is refused.
2. **Private bucket `review-photos`.** No storage policy: only the service role writes, reads and signs (`lib/server/privileged/reviewPhotos.ts`). The name is a random UUID. `reviews.photo` holds it; the client sets it only through `client_review_photo(token, path)`, which only the server may call, which checks the link, and which only works while the review is still waiting ("new"). It returns the old name, so the server deletes the replaced file.
3. **The manager sees it** through a signed link that lasts ten minutes, made on the server for each page view.
4. **Public only once approved, as a new copy.** When a review is approved and its author agreed to publication, the server copies the clean file to the public bucket `review-photos-public` under **another random name** (`reviews.photo_public`). The private name never appears on the site. When the review is hidden, reopened, or the copy no longer matches, the server removes the public copy and clears the column. One function, `syncReviewPhoto(id)`, does both and can be run again safely.
5. **The client may remove their photo** while the review waits (a checkbox), which deletes the private file.

### A typo fixed by the atelier

6. The manager may change `reviews.text` (column grant, the existing "manager decides" policy). The first time the atelier changes it, a trigger keeps the client's words in `reviews.client_text`; the admin shows them under the corrected text. A client correcting their own review clears it. The `activity` log records every change, as before.

### Product page and JSON-LD

7. **`product_reviews(slug)`** returns the approved, published reviews of orders that contain that product (`order_items.design ->> 'slug'`, set by web orders), with the photo's public name, and their count and average. The product page shows them before the reviews the team entered for that product. The JSON-LD `aggregateRating` counts both kinds **for that product only**, never the atelier-wide reviews, which Google would read as a false claim.

### The review ask

8. **The automatic ask is off unless `REVIEW_ASK_SEND=on`** in the deployment's environment. `runAutomations` then leaves the `review_request` list untouched: nothing is claimed, so nothing is lost. The owner's yes is what switches it on (one variable in Vercel), not a code change.
9. **The delay is one week**, as CON-387 asks. The migration moves the default (5 days) to 7 only where nobody changed it.
10. **Until then the admin shows the queue.** `review_asks()` (team only) lists delivered orders past the delay with no review yet, and whether someone already asked. `/admin/reviews` shows them under "Avis à demander", each with a link to its order, where "Demander un avis" opens WhatsApp with the message ready: a person sends it, not a job.

## What this does and does not protect

- **Protected:** no photo of a client's home is public before the manager approves it and the client agreed. No GPS or phone details are kept, even privately. A stranger cannot read unapproved reviews or photos, nor write without a link (`tests/db/reviews.test.ts`). Nothing is sent to real clients from this change.
- **Not changed:** an approved photo is public to whoever has its address, like the "Our work" photos (ADR 0019 applies the same rule to the studio photos). Hiding the review removes it.
- **Removed with the demo (CON-411):** `purge_demo()` and `end_expired_demo()` return the names of the demo reviews' photos and public copies (`review_photos`, `review_photos_public`), and the server deletes them right after the rows (`lib/server/privileged/demo.ts`). The hourly `orphan_files` sweep also covers both review buckets, a day after upload, for anything a failed removal leaves behind (`20261231000088_review_photos_purge.sql`).
- **Code before the migration:** `reviewPhotosReady()` checks the columns exist; until then every page works as before, without photos, typo fixes or the asks list.

## Options not taken

- **Reuse the `uploads` bucket** (studio photos): its files are shown to whoever holds the address, which is too open for a photo of a home that nobody has approved yet.
- **Reuse the `gallery` bucket for public copies:** "Our work" has its own consent (per order) and its own removal; mixing the two would let one answer remove the other's photos.
- **Serve approved photos through a site route that checks the status on each view:** slower on every page view, for no safety gained once approved.
- **A database flag for the ask:** the owner can already switch automations in the admin, and a click there would send. An environment variable needs the developer and is the owner's explicit yes.
