TASK: Move admin "Pages" (list, page editor, new page) to the glass design already used by Collections

GOAL
The owner opens /admin/pages and any page inside it and sees the same design as /admin/collections. Every field, button and message that exists today is still there and still saves. The site itself does not change.

PICTURES (same folder; the owner approved the design; the product rows and the 768-1439 list layout were refined afterwards)
- pages-1-list.png: list, light and dark, 1440 and 390.
- pages-2-home.png: Home page editor, light and dark, 1440 and 390.
- pages-3-terms.png: Terms page editor, light and dark, 1440 and 390.
- pages-4-list-1280.png: list at 1280. Between 768 and 1439 language chips sit on a second row.
Percentages, conflict counts, dates, photos and the "Lookbook spring" page in the pictures are made up. Show real data.
- mockup-styles.mjs: exact CSS of the pictures (classes .pg-*). A reference for sizes, not code to paste.
Shop, About, Collections, custom pages and "New page" are not drawn. Build them from the same cards; section D lists every field.

START
- `git fetch origin`, new branch `feat/admin-pages-glass` from `origin/staging`. One PR into `staging`. Do not merge it.
- Read first: AGENTS.md, docs/wiki/synarava-cms.md, components/admin/collections/* and components/admin/pages/*.
- Collections is the pattern. When this text does not say how something behaves, do what Collections does.

A. LIST (/admin/pages)
1. Route: wrap in `<div className="adm-glass adm-glass--page">` as app/admin/(admin)/collections/page.tsx does. Load pages, conflict signals (section F) and translation locales. A failed signals request logs and returns state "failed", as in Collections; it never shows "No conflicts".
2. pages-cms.tsx: same structure and classes as collections-cms.tsx: `.adm-catalog`, sticky `.adm-catalog__header`, title "Pages", caption "13 pages on your site" (real number; "1 page"), primary button "New page", tabs All / Published / Draft / Archived (tablist label "Page status"), "Conflicts N" filter, last-check line, AdminAlert, and the existing "Translate missing" control with entityType="PAGE".
3. Groups, in this order, each with an h2 (13px, weight 600, muted; 22px above the group, 8px below the heading). Hide a group with no rows after filtering.
   - Shop: home, shop, collections
   - About and help: about, care, faq, shipping, returns
   - Legal: terms-and-conditions, offer, privacy, dispute-resolution
   - Your pages: everything else, including manifesto
4. Card: `adm-catalog-card adm-catalog-card--page`.
   - 1440 and up: columns `60px minmax(0,1fr) auto 104px 180px`, column gap 16, vertical padding 12.
   - 768 to 1439: columns `60px minmax(0,1fr) 104px 180px`, row gap 8; chips on row 2, from column 2 to the end, left aligned; photo spans both rows, aligned to the top.
   - Up to 767: columns `56px minmax(0,1fr)`, then chips, status and actions below, as the Collections phone card does.
   - Photo 60x60 (56x56 on phone), radius 14, `object-fit: cover`. Set min and max width too, otherwise the photo covers the text.
   - Actions start at the left of their column so icons line up between rows.
5. No main photo: a tile the same size, background `--adm-field`, icon colour `--adm-ink`, Phosphor duotone icon 26px (28px in the editor header): home House, shop Storefront, collections Stack, about Heart, care Sparkle, faq Question, shipping Truck, returns ArrowUUpLeft, terms-and-conditions Scroll, offer Handshake, privacy LockKey, dispute-resolution Scales, others FileText. Add them to ADMIN_ICONS in components/admin/shared/admin-icons.tsx under new names with weight "duotone". Do not change existing icons.
6. Text in the card: title (link to the editor; Home is called "Home" here and in the editor header, not its headline); one line "/slug" plus " · 13 sections" for pages with ordered sections, " · 5 of 6 sections on" for home, " · 6 collections" for collections; then "Updated 26 Dec 2026 · Created 19 Oct 2026".
7. Language chips: ProductListSignals, with syncStatus from the translation row. Pages have no review step: make `reviewed` optional in AdminProductLocaleSignal; when it is absent a complete language has tone "ok" and the tooltip says nothing about review. Products and Collections stay as they are. Status text and "N conflicts" as in Collections; "N conflicts" opens the same link as in F3.
8. Actions: CatalogRowActions with noun "page". Details opens the existing AdminRecordMetaModal. Publish, Draft, Archive keep their confirm dialogs and actions. Delete is not shown for protected pages (isProtectedPage); the server already refuses them. Clicking the card or pressing Enter on it opens the page, as in Collections.
9. page-delete-button.tsx is in Russian today. The delete dialog becomes English, same wording style as deleting a collection: title "Delete page", what is deleted, that it cannot be undone, button "Delete permanently". Remove the old button component if nothing uses it.

B. SHARED PARTS (one mechanism, no copies)
1. CollectionEditorShell becomes one shared editor shell used by Collections and Pages. Move it to components/admin/shared/, with props for back link and label, noun, thumbnail or icon tile, and the language tabs node. The Collections screen must look and behave exactly as before.
2. SaveButtons and CatalogRowActions: add "page" to `noun`; CatalogRowActions gets a way to hide Delete.
3. AdminSectionCard: add optional collapsing (title, one-line summary, slot for the switch, 40x40 caret button with aria-expanded). Closed content STAYS MOUNTED so its inputs are still in FormData. Copy how AdminCollapsiblePanel hides content; do not unmount and do not use `inert`.
4. Export new shared parts from components/synarava-cms. Update docs/wiki/synarava-cms.md and the synarava-cms skill in both .agents/skills and .claude/skills.
5. If an existing shared part does the job, use it. Do not create a second field, dialog, switch or button style.

C. EDITOR FRAME (all pages)
1. Header: back to Pages; main photo or icon tile; page name; "/slug" and Published or Draft; "N conflicts" (only when there are any); "Open on site" (new tab; same path logic as the Google preview, language of the active tab; only for a published page; not on manifesto, which has no page on the site); Save.
2. Sticky language bar as in Collections: tabs with percent. Right side: "5 of 6 sections on site" for home, "13 sections" for ordered-section pages, nothing for others.
3. Unsaved changes: today Pages does not track them. Use ONE mechanism: compare `new FormData(form)` with a snapshot taken after load and after each successful save. That sees uncontrolled inputs (photo files, link fields, date, email, status, switches) and order changes too. Compare files by name and size. A key belonging to a language (adminLocaleFieldName) marks that language; every other key marks English. Recompute on form change and after state changes. Show the dot on changed languages, Save in the sticky bar, and the leave warning through useUnsavedLeaveGuard, as Collections does.
4. Body: `adm-pe-grid`, main column and a 340px side column. Below 1200px one column, main first.
5. Side column: "Translation" (non-English tabs only: "Empty fields show the English text."; plus URL handle on custom pages), "Main photo" (image field with previewAspect "photo", then "Photo description" = today's alt text), "Publishing" ("Site state" select, then Updated and Created).
6. Last card in the main column: "Search" with SEO title, SEO description, and the existing Google preview. Excerpt: on Home it is "Search summary" in this card, and on Collections it also stays here; on every other page the site prints it under the title, so it goes in "Page header".
7. Keep working exactly as now: "Save {title}" confirm dialog; the "Admin was updated" screen with kept edits; scroll position and open cards after save; the saved-page cache in page-route-editor.tsx; validation messages; add, remove and reorder shared by all languages; old Portuguese texts read from content.translations.pt.
8. "Page not found" in app/admin/(admin)/pages/[slug]/page.tsx also gets the new look.

D. FIELDS. Nothing may disappear. Help texts move with their fields.
The current conditions in page-editor-form.tsx decide which field exists on which page. Keep them. If this list and the code disagree, the code wins: keep the field and mention it in the PR.
Keep every field label and aria-label as it is today, even where the pictures use shorter words. Keep material rows as the collapsible panels they are now.
1. HOME: six cards in site order. Each has the on/off switch (existing checkbox name and aria-label, 46x28, on #1f9d55, text "On site" or "Hidden", text hidden on phone). On first open, Hero is open and the rest are closed.
   Icons PanelTop, LayoutGrid, ShoppingBag, Gem, Quote, Megaphone. A closed card shows one summary line: collection names; product names; "3 materials"; the quote; the headline. A hidden section has a grey icon tile and a muted title.
   - Hero: headline, eyebrow, description, button text, button link. Its photo and photo description are in the "Main photo" side card.
   - Featured collections: background label, ordered collections, add.
   - Product showcase: heading, eyebrow, description, View all label, products 1 to 4.
   - Material lexicon: eyebrow, title, note label, ordered materials (name, category, description, properties, image, image description), add, the "incomplete" warning on a material.
   - Manifesto: quote, label, attribution.
   - Final call to action: headline, introduction, label and link, secondary label and link, collage photos 1 to 4, closing statement, contact email checkbox with label and email.
   If the contact label or email is invalid, open this card and scroll to the field.
2. Product and collection rows (home, collections): photo 48px radius 10, name 14/600 (wraps), category 13 muted (collections: /slug), "Change", up, down, remove. One column at every width; on phone the buttons go on a second line. The existing AdminSelectField of each slot is ALWAYS mounted and is the only value that is submitted; the row is just a view of it. While the row is shown, hide the select the same way closed panels hide content (no unmount, no hidden input copy). "Change" reveals it, focused; choosing a value hides it again. An empty slot shows the select straight away. Keep today's limits (exactly four products: "remove" empties the slot, it does not delete it) and keep already chosen items disabled in the list. Labels stay "Product 1", "Photo 1", "Collection 1".
   Extend the options passed from the route with image and category. getAdminCatalogData() already loads product media (`media[].url`) and `shopifyCategoryName` (show only the last part of the path). No new database query.
3. SERVICE pages (SERVICE_PAGE_SLUGS in the code) and LEGAL pages (isLegalDocumentSlug): card "Page header" with title, eyebrow and intro, then one card "Sections" with "Add section" in its header.
   A row: number, name, first line of the text in muted, up, down, delete. Min height 58, buttons 40px (36 on phone), thin separators. Clicking the row opens section name, title and body under it. A new section opens by itself. Limit stays 40.
   LEGAL also has "Last updated label" and "Last updated" (in "Page header"), and Intro paragraph on Offer and Terms.
   LEGAL pages show Body, CTA label, CTA link, Quote, Secondary title and Secondary body today. Keep them. On Privacy, Body is the intro shown on the site, so it goes in "Page header" as "Intro". The rest goes into one closed card "More text" at the end, before Search.
4. SHOP: "Page header" (title, hero description, products available label), "New arrivals", "Shop by product type", "Product filtering", "Collections callout" (eyebrow, heading, primary button label, secondary link label). All fields of shop-page-editor-sections.tsx stay.
5. COLLECTIONS: the six blocks of collections-page-editor-sections.tsx, each a collapsible card, same fields, no "01 /" numbers. Title is only for search: put it in "Search". First card open.
6. ABOUT: "Page header" (title, eyebrow, introduction, button label and link), "Movement" (headline), "Manifesto" (headline, copy).
7. CUSTOM pages and manifesto: "Page header" (title, eyebrow), "Text" (body, quote), "Side block" (secondary title, secondary body, button label and link).
8. Fields that are hidden on a page today but still submitted must still be submitted with the same value.

E. NEW PAGE (/admin/pages/new)
Same shell and cards as a custom page. The heading stays as today ("Untitled page", then the typed title). The slug field is in "Page header", status in "Publishing" (default Published, as now). Keep the existing language tabs (all translation languages) and all field labels; fields of inactive tabs stay mounted, because autosave reads the form. Autosave of the draft, field names sent to the server, and going to the new page after creation stay as they are. Button "Create page". Show only the fields the form has today: no photo, SEO or Google preview before the page exists.

F. CONFLICTS AND PERCENT
1. Add getPageConflictSignals() in lib/shopify/catalog-conflict-signals-server.ts: signalsFromWaterfall({ kind: "catalog" }, "system", "PAGE", { skipRefresh: true }). Widen the type; do not write a new counter. It must not call Shopify. The scope is "catalog" because the menu badge uses it, so the list total equals the number next to Pages in the menu. Add a test for that.
2. The editor's "N conflicts" uses the same signals. Remove the second source (getLatestReconcileDifferences) from the page editor route only; other screens keep it. In components use useSyncedState for signals; conflict-display-guards.test.ts must pass unchanged.
3. The button opens /admin/translations?entityType=PAGE&entityId=<id>, as the current warning does. No conflict-resolving window for pages in this task.
4. Percent: one function pageLocaleReadiness in lib/pages/localization.ts, used by both the list and the tabs, returning the shape the Collections one returns.
   - English: entityLocaleReadiness with PAGE_FIELD_REGISTRY. Do not count `body` on collections, offer and terms-and-conditions: the site does not show it there.
   - Other languages: of the texts filled in English, how many are filled in this language. Texts are PAGE_TRANSLATABLE_LOCALE_FIELDS (reuse missingLocaleFieldKeys) plus name, title and body of each ordered section (matched by id) and the text fields of each home material (matched the way mergeMaterialLexicon does). Skip `body` on the same three pages. Portuguese reads the old content.translations.pt when there is no translation row.
   - Nothing filled in English: 0%, not NaN. 100% only when nothing is missing (round down).
   - Tests: nothing translated, half, all, a page with sections, a collections page reaching 100%.

G. LOOK
- Use existing tokens and classes (.adm-glass, .adm-pe-*, .adm-section-card, .adm-catalog-*). New CSS for the list goes in components/synarava-cms/views/glass/adm-glass.css, for the editor next to `.adm-pe` in app/globals.css.
- Flat pearl background. No violet, beige, bronze or brown; no grid or dot pattern; no new accent colour.
- Sticky: list header and language bar must stay visible while scrolling, not overlap the top bar and not jump, at 390 and 1440.
- Buttons are at least 36px on phone. No horizontal scroll at 390, 768, 1024, 1280, 1440. A long title or slug wraps or shortens with dots; it never covers anything.
- Everything works with the keyboard; focus is visible.

H. TESTS AND DOCS
- Update for new names and markup only, keeping what each test checks: components/admin/pages/__tests__/*, e2e/admin-pages.spec.ts, e2e/admin-sticky-locale.spec.ts, e2e/admin-layout.spec.ts, home-section-visibility-editor stories. Keep data-component="PagesCms" and data-component="PageEditor".
- These assertions change meaning on purpose; replace them, do not delete them:
  * page-editor-form.test "keeps Save page in the shared AdminListWorkspace sticky header": check instead that `.adm-pe-header` contains "Save page" and `.adm-section-tabs__bar` contains `.adm-locale-workspace-header`.
  * Panel button names "01 / Hero" ... "06 / Final call to action" and the Collections "01 / ..." names lose the numbers: the caret button is named by the card title.
  * e2e/admin-sticky-locale.spec.ts: the element that must stay within 2px of the content top is now `.adm-section-tabs__bar`. Same tolerance, same no-write check.
  * e2e/admin-pages.spec.ts: rows are `.adm-catalog-card`, status is `[data-role="workflow-status"]`, delete button "Delete", confirm "Delete permanently" (see e2e/admin-collections.spec.ts).
  Any other assertion that would need a changed meaning: STOP and ask.
- New tests: every form field name submitted before is still submitted, for home, shop, collections, about, terms, faq and a custom page, with all cards closed (write this test on the OLD code first and save the list of names; it must pass after the change); an invalid contact email opens its card; unsaved dot appears and disappears after save; delete is absent for protected pages; groups and filters.
- Update §11 in docs/testing/admin-test-cases-playwright-en.md and docs/testing/admin-test-cases-manual-ru.md.
- Before push: `pnpm lint && pnpm typecheck && pnpm test:run && pnpm build`, then `pnpm test:e2e:admin` on a local database.

ANSWERS TO LIKELY QUESTIONS
- May I rename form fields or change the save action? No. The server side of saving does not change.
- May I change the database? No.
- The picture and an existing shared component differ by a few pixels? Use the shared component.
- A field is in the code but not in this text? Keep it in the nearest card.
- No photo for a product? Show the `--adm-field` tile.
- Should I add search or sorting to the list? No.

RULES
- Files you may change: components/admin/pages/**, components/admin/collections/** (only to use the shared shell), components/admin/shared/**, components/admin/products/product-sync-strip.tsx (noun only), components/synarava-cms/**, app/admin/(admin)/pages/**, app/globals.css, lib/pages/**, lib/shopify/catalog-conflict-signals-server.ts, lib/shopify/__tests__/**, components/admin/products/product-list-signals.tsx and lib/admin/list-products-shared.ts (only to make `reviewed` optional), the tests and docs named above, both synarava-cms skill copies. Anything else: STOP and ask.
- Never weaken, skip or delete a check. No --no-verify. After 2 failed attempts at one problem, stop and describe it.
- No writes to production or to Shopify. Do not press Push or Resolve while checking.
- Do not commit artifacts/ or graphify-out/. The repository is public.
- Do not open the PR half done. If something is missing, say what and why.

PR TEXT
Answer every point A1 to H with the file or test that proves it. Attach screenshots of the list, Home, Terms, Shop, About, Collections, a custom page and New page: light and dark at 1440 and 390, plus the list and Home at 768, 1024 and 1280.
