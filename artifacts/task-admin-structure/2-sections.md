# Task 2 of 2. Shared is split into the right sections

Start ONLY after task 1 is merged into staging.

## GOAL
The owner finds each setting where they look for it. "Shared" today holds seven unrelated things with separate saves and the old gold look. After this it is two screens in the approved editor design: Product setup and Site frame.

Approved pictures: product-1440-light.png, product-390-dark.png (Product setup; its code rows use the list from task 1), menu-1440-light.png, menu-1440-dark.png, menu-390-light.png (Site frame). Values and percentages in the pictures are examples. Everything that exists today must still be there, even if a picture does not show it.

## START
`git fetch origin`, new branch `feat/admin-sections` from origin/staging. One PR into staging. Do not merge it.

## 1. MENU
- Shop: Catalog, Collections, **Product setup** (new, /admin/product-setup, icon `faders`), Reviews, Marketing
- Site: Pages, **Site frame** (was Shared, the address stays /admin/shared), **Cart & login** (was Cart & account, the address stays /admin/commerce), Customer account, Meta, Translations
- System: unchanged, but Account becomes **Admin login** (address stays)
Badges stay with the same data.

## 2. WHERE EACH THING GOES
| Today in Shared / Cart & account | Goes to |
|---|---|
| SKU policy (profile, versions, assignments, audit) | Product setup, tab SKU policy |
| Taxonomy labels | Product setup, tab Categories |
| Product texts `product-continue-exploring`, Fit film | Product setup, tab Product page |
| Announcement bar | Site frame, tab Announcement |
| Menu links, `header-chrome` | Site frame, tab Header |
| Cart & account group `entry` (cart, login, cart count) | Site frame, tab Header |
| All footer groups, links, emails | Site frame, tab Footer |
| `cookies-consent`, `cookies-page` | Site frame, tab Cookies |
| `service-contact` | Site frame, tab Contact |
| `home-archive`, `home-material`, `home-final-cta` | Pages > Home, in the card of the matching section |
| `reviews-form`, `reviews-block` | Reviews page, one collapsed card "Form and block texts" |
| Cart, checkout, login groups | stay in Cart & login |
Each text has exactly one place. Storage keys and the database do not change. NO data migration.

## 3. SAVING (most important, this can destroy live texts)
`saveStorefrontCopyAction` reads EVERY key and writes "" for any key missing from the form. It also demands header, footer and email payloads each time. `saveCommerceCopyAction` does the same with its keys. If a screen with fewer fields calls them as they are, it ERASES the texts of the other screens in all languages.

Do this:
- One server function takes the group ids being saved and writes only the keys of those groups. The list of keys comes from STOREFRONT_COPY_GROUPS / COMMERCE_COPY_GROUPS on the server, never from the browser. An unknown group is rejected.
- A key of a saved group that is missing from the form is an error, not "". An empty field sent by the owner still clears the text as now.
- Header links, footer links and emails are validated and saved only with their own tab.
- The clean-up of legacy keys stays with the tab that owns them (header keys with Header, footer keys with Footer, MOVED_HEADER_ACCOUNT_KEYS with the `entry` group). Do not lose it.
- Validate everything first, then write. Merge with the stored value, as `setStorefrontCopy` does now.
- Site frame > Header writes two settings (storefront copy and commerce copy). If the second write fails, say exactly what was saved and what was not.

Save button: one per screen, in the header, and it saves the open tab. Switching tabs keeps what was typed and marks the unsaved tab with a dot. Leaving the screen with unsaved changes warns the same way the product editor does.
Home: these texts are saved together with the Home Save, after the page itself was saved, never by draft autosave.
Exceptions that keep their own action: SKU "Publish rules", Shopify threshold conflict, Send to Shopify / translation buttons.

## 4. LOOK
- Use the existing editor frame (`AdminEditorShell`, AdminLocaleTabs, AdminSectionTabs, AdminSectionCard, AdminOrderedList from task 1). Extend AdminEditorShell for a top-level section: no back arrow, no slug, a subtitle. No second shell.
- If a tab has no languages (SKU policy), there are no language chips and the tabs stand on the left.
- Warm accent and grey fields as in the product editor, light and dark. No gold buttons, no violet, no "[ SYN-ADM // ... ]" lines, no grid backgrounds.
- Rare fields are collapsed cards with a one-line summary: Menu controls, Cart count wording.
- Phone: Save stays reachable, sticky bars do not cover content, no horizontal scroll, targets 44px.

## 5. SKU POLICY
- Cards: Number format (Separator, Digits at the end, Version, Allowed characters), Codes by category, Publishing (example SKU, state, Publish rules), and collapsed: Versions, Assignments, Audit.
- Codes by category are rows category + code instead of raw JSON. Same data is sent to the SKU service. Empty or repeated category is an error at that row; never silently drop or merge a row.
- Order means nothing here, so these rows have no grip and no Move buttons.
- Header Save = today's Save draft. Publish rules publishes the SAVED version; if there are unsaved changes it is disabled and says to save first. Publishing asks for confirmation.
- The example SKU is computed from the fields, it calls nothing and reserves nothing.
- "SKU service is not configured" and "service returned an error" stay visible as messages. In both cases Save and Publish are disabled and no example data is shown as if it were real.

## 6. ANNOUNCEMENT
Move it as it is. A free-shipping test is running on the live shop: do not change the threshold, the on/off state, its texts or its save and Shopify behaviour. Restyle only.

## 7. OLD LINKS
The part after # never reaches the server, so redirect in the browser from /admin/shared: `#shared-sku-policy`, `#shared-taxonomy`, `#shared-product` to the tab in Product setup; `#shared-home` to Pages > Home; `#shared-reviews` to Reviews. `/admin/commerce#commerce-entry` to Site frame > Header. An external workflow links to `#shared-sku-policy`, so it must keep working. `/admin/settings` still redirects.
Update links in the code: taxonomy editor, lib/shopify/catalog-check-progress.ts (its "Free shipping" and "Shared texts" items), nav config, docs/wiki, docs/testing, the admin help articles. Search for `/admin/shared`, `/admin/commerce`, "Shared", "Cart & account".
After a save the page that shows the setting is refreshed (`revalidatePath`), including /admin/product-setup.
Every server action keeps requireAdminSession, with the new path where the screen moved.

## 8. TESTS
- For EVERY tab and for Home and Reviews: fill all texts in all languages, save that one tab, all other keys are byte-for-byte the same. This is the main test of the PR.
- Missing key, unknown group, no session: rejected, nothing written.
- Each group id from STOREFRONT_COPY_GROUPS and COMMERCE_COPY_GROUPS is shown on exactly one screen (guard test, so a new group cannot get lost).
- SKU rows to the same JSON and back; repeated category; service off; publish blocked with unsaved changes.
- Old links lead to the new place.
- One e2e: change a footer text, save, see it on the site, and the cookie text is unchanged. Restore it.
- Update existing tests, keep what they check, and name every changed assertion in the PR.

## RULES
- Files you may change: components/admin/**, components/synarava-cms/**, app/admin/**, lib/content/** (save and group helpers, not the keys or defaults), lib/shopify/catalog-check-progress.ts (links and labels only), app/globals.css (admin styles), tests, docs and e2e for the above. Anything else: STOP and ask.
- The storefront must look and read exactly the same.
- No schema change, no new dependency, no writes to production or Shopify.
- Never weaken, skip or delete a check. No --no-verify. After 2 failed attempts at one problem, stop and describe it.
- Do not commit artifacts/ or graphify-out/. The repository is public.
- Do not open the PR half done.

## PR TEXT
Table "old place, new place", how saving was made safe with the test names, changed assertions, screenshots of every tab at 390 and 1440 in light and dark, what you did not check.
