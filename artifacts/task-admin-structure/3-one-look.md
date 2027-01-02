# One look for the whole admin

Start right after the PR 650 fixes are pushed. Do NOT wait for its merge. Branch `feat/admin-one-look` from origin/staging. One PR into staging. Do not merge it. The task `2-sections.md` comes AFTER this one.

Pictures: `now-old-screens.png` (the six old screens, light and dark), `target-list-1440.png` and `target-editor-1440.png` (the approved look).

## GOAL
Half of the admin is in the approved look (Catalog, Collections, Pages, product editor, menu). The other half still has beige backgrounds, gold buttons, brown text and technical lines like "[ SYN-ADM // CTRL ]". After this PR every admin screen looks like one product, and the old look no longer exists in the code.

## WHY IT HAPPENS
There are two sets of colours in `app/globals.css`. The old beige/gold set is the base on `.admin-terminal, .admin-modal-root` (about line 2203) and its light copy (about 2327), with a gold glow as the page background. The new set (about line 7543, "Product editor") works only on pages containing `.adm-pe` or `.adm-catalog`. Any other page falls back to gold.

## PART 1. CODE: ONE SET OF COLOURS
- Make the new set the base on `.admin-terminal, .admin-modal-root` for light and dark. Delete the old values and both gold background gradients. Page background: `#f5f6f8` light, `#0b0a0a` dark, flat.
- Delete the `:has(.adm-pe, .adm-catalog)` condition where it only switches neutral colours. KEEP the language tint while a translation is edited.
- The main button, secondary button, fields, tabs and cards get the approved look from their normal classes, not only inside `.adm-glass.adm-pe`. Move the rule to the base class and delete the scoped copy. Never add a second copy per page.
- Delete what becomes unused: `--adm-mark-*`, `--adm-violet*` (its uses become neutral, or the matching status colour), dead `adm-*` classes. Before deleting a class, search components, app, stories, tests and strings.
- Guard test: no `#d8b66a`, `#8a661f`, `#7b5b1c`, `#f2f1ee`, `rgba(216, 182, 106`, `rgba(138, 102, 31` in the admin part of globals.css; no `SYN-ADM` in `app/admin` and `components/admin`; every variable used as `var(--adm-...)` is defined.
- The admin part of `globals.css` must end SHORTER than it started. Write both numbers in the PR.

## PART 2. SCREENS
One page header everywhere, the same component as in Pages and Catalog: title, one short grey line (one sentence), main action on the right. If it exists only as markup, extract it ONCE into `components/admin/shared` and use it in the old and the new screens. Remove every "[ SYN-ADM // ... ]" and every "[ ... ]" line. No letter-spaced capitals for labels: normal 13px, weight 600, muted colour. White cards, radius 20px, soft shadow as in Pages. Numbers in tabular figures. Everything that is on a screen today stays there, except what is named below.

1. **Overview** (`/admin`). Title "Overview", as in the menu, not "Control Room". Instead of eight tiles, four cards, each a link: Products 37 with "19 live, 18 draft"; Collections 2 with "2 live"; Pages 15; Reviews 3 "to check" (warm accent only when above 0). Plain numbers, no "02", no codes PGS/CAT/COL/REV. The language goes into the grey line. The two lists below keep their rows and "Edit all"; use the shared status badge with full words instead of PUB and DRF. Phone: cards 2 by 2.
2. **Marketing**. Shared tabs (the same as Catalog: All, Published, Draft), "Scan now" is the warm main button in the page header. Empty state: one sentence and the button, no empty table header.
3. **Meta**. Health list: items that need attention first, then partial, then OK. Status is a badge at the right, not capitals beside the name. Counts as in Overview cards.
4. **Infrastructure**. Status colours from the shared badge, charts use the new neutral and accent colours in both themes. Nothing else.
5. **Customer account** and **Cart & account**. Same editor frame as Pages > Home: `AdminEditorShell`, language chips and section tabs in one sticky bar, cards, Save in the header. No yellow outline, no blue-grey field background. If `AdminEditorShell` needs a mode without back arrow and slug, add it there: task 2 needs the same mode. Saving code, field names and order of fields do not change.
6. **Account** (admin login) and **Help**, list and article: page header, cards, shared badge.
7. **Shared, Translations, Reviews, Mission Control**: no layout work. They only receive the colours of Part 1. Check that nothing breaks. For Mission Control read `docs/adr/0005-mission-control-hub.md` first and add nothing to it.

Text: the admin speaks English. Put into English the Russian leftovers in `marketing-cms.tsx`, `taxonomy-labels-editor.tsx`, `languages-panel.tsx`, `customer-account/page.tsx` ("обменка") and "Analytics не подключён". Shorten page introductions to one sentence; anything a person needs to know moves into the existing help mark. Do not touch storefront texts, and help articles only change their look.

## EVERY SCREEN MUST
- have no horizontal scroll at 390 and 1440, touch targets at least 44px on phone, nothing hidden under sticky bars;
- work in light AND dark, text contrast at least 4.5:1;
- have no gold, beige, brown or violet, and no grid or dot background. Language chips and status colours stay as they are;
- use components from `@/components/synarava-cms`. A missing piece is added there once, never on one page.

## TESTS
Guard test from Part 1. Overview: right numbers, each card links to its page. Customer account and Cart & account: existing save tests pass WITHOUT changing what they check. Update stories and `docs/wiki/synarava-cms.md`.

## RULES
- Files: `app/globals.css` (admin part only), `app/admin/(admin)/**` pages (markup, no data changes), `components/admin/**`, `components/synarava-cms/**`, tests, stories, docs. Anything else: STOP and ask.
- `admin-ordered-list.*` and its CSS belong to PR 650: do not edit them here.
- No change to server actions, database, permissions, Shopify or the storefront. The storefront must look exactly the same.
- No new dependency. Never weaken, skip or delete a check. No `--no-verify`. After 2 failed attempts at one problem, stop and describe it.
- Do not commit `artifacts/` or `graphify-out/`. The repository is public.
- You have no database and no admin login in the cloud. That is known: do not ask about it. Check with Storybook and tests, and list in the PR what you did not see live. The architect checks the live admin.
- Do not open the PR half done.

## PR TEXT
Per screen: what changed. Lines of CSS before and after. List of deleted classes and variables. Storybook pictures in light and dark at 390 and 1440. What you did not check.
