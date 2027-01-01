# Video goes into the photo card where it is shown. Remove the Videos tab.

## GOAL
The owner inserts a video in the same card as the photo, on the screen of the page that shows it. No separate Videos screen.

Picture: video-card.png (approved). Left: the card with a photo. Right: the same card after a video was inserted. The picture gives layout and wording; use the existing library look (AdminSectionCard, light and dark).

## START
`git fetch origin`, new branch `feat/video-in-page-editors` from origin/staging. One PR into staging. Do not merge it.

## Where video lives after this change
| Place | Editor | Stored in | Photo under it |
|---|---|---|---|
| Home hero | Pages > Home, "Main photo" card | page content `heroVideo` | yes, `heroImage` |
| About hero | Pages > About, "Main photo" card | page content `heroVideo` | yes, `heroImage` |
| About movement section | Pages > About, existing "Movement" card | page content `movementVideo` | no (section stays hidden without video, as now) |
| Film on all products | Shared, new card "Fit film" with the note "Shows on every product page" | SiteSetting `site-videos.braceletFilm` (as now) | no |

One video per place. The Home rotation of four videos goes away (owner agreed). Video is shared across languages.
Production has no video on Home, About or a product page today, so NO data migration.

## A. One control
Extend the library (components/synarava-cms, components/admin/shared): one media control that accepts a photo OR a video, built from the existing ImageFileField and AdminVideoField. Do not write a third uploader.
- Drop or choose a file; the type decides photo or video.
- Video inserted: preview in the same place, "Video · duration · size" if cheap to get, Replace and Remove work the same.
- With video: a small row shows the photo, "Shown while the video loads or if it can't play", button Change. No photo is allowed; the row then says to add one.
- Remove is reversible until Save ("will be removed when you press Save" + Undo).
- Removing the video keeps the photo.

## B. Upload and save (most important)
- Videos are up to 100 MB. Server Actions here are capped at 12 MB (next.config.ts), so a video must NEVER be inside the page form's Server Action. Upload it through `/admin/api/videos` (outside the proxy matcher), then save only its URL with the page.
- Upload happens on Save, before the page action, with visible progress and Cancel. Save is blocked while it runs.
- Upload failed, wrong type or too large: the page is not saved with a broken value, the current video stays, the error says why and that nothing changed.
- The server checks the URL it receives with `siteVideoObjectKey` (our bucket, allowed slot). Anything else is rejected.
- A replaced or removed video file is deleted from the bucket only after the page save succeeded, and only if nothing else uses it.
- Admin session required everywhere, as now.

## C. Storefront
- Home and About read the video from page content; products read it from the setting. Use the existing `resolveHeroBackdrop` (video with photo as poster).
- Keep the play/pause button and reduced-motion behaviour.
- Revalidate the affected pages after save, as the videos route does now.

## D. Remove
The Videos menu item, app/admin/(admin)/videos, components/admin/site-videos, the slots nobody reads any more, and help/tooltip texts that say "uploaded under Videos". /admin/videos redirects to /admin/pages.

## E. Tests
- Upload rejects: no session, over 100 MB, not MP4/WebM, unknown slot.
- Page save keeps the old video when upload or save fails; rejects a foreign URL; deletes the old file only after success.
- Storefront: video with poster; photo only; no video and no photo; movement section hidden without video.
- One e2e: put a small video into Home, save, see it on the home page, remove it, see the photo.
- Update existing tests for the removed screen and keep what they check. Name every changed assertion in the PR.

## RULES
- Files you may change: components/admin/**, components/synarava-cms/**, components/{home,about,artifacts}/** only for the video source, app/admin/**, app/[locale]/{page.tsx,about/page.tsx,artifacts/[id]/product-page.tsx}, lib/site-videos.ts, lib/content/** for the two new fields, app/globals.css, tests, docs and e2e for the above. Anything else: STOP and ask.
- Never weaken, skip or delete a check. No --no-verify. After 2 failed attempts at one problem, stop and describe it.
- No writes to production or Shopify. No schema change. No new dependency.
- Do not commit artifacts/ or graphify-out/. The repository is public.
- Do not open the PR half done.

## PR TEXT
Answer A to E, each with the file or test that proves it. Attach screenshots of the Home card with photo and with video, and the About and Shared cards, light and dark.
