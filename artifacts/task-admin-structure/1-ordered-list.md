# Task 1 of 2. Ordered list: compact rows with drag

## GOAL
Every list the owner reorders in the admin becomes compact: one line per item, drag to reorder, fields open on press. Today four menu links take two phone screens.

Approved pictures: menu-390-light.png (closed), menu-390-drag.png (dragging), menu-390-open-dark.png (one row open), menu-1440-light.png, menu-1440-dark.png.
Take ONLY the list from these pictures. The new "Site frame" screen around it is task 2, do not build it here.

## START
`git fetch origin`, new branch `feat/ordered-list-drag` from origin/staging. One PR into staging. Do not merge it.

## ONE COMPONENT
Extend `AdminOrderedList` (components/admin/shared/admin-ordered-list.tsx). No second list component. Use `motion` (already installed): `Reorder.Group`, `Reorder.Item`, `useDragControls`. No new dependency.

Add to the component: a row summary (title, optional muted detail, optional thumbnail) supplied by the caller. The component owns grip, caret, Move up, Move down, Remove and Add. Remove `showItemControls`, `variant="card"`, `AdminOrderedListItemActions` and their CSS once no caller needs them.

Row:
- Closed: 52px high, radius 14px, grey field surface. Grip 44px wide, title, muted detail with ellipsis, caret. The whole line except the grip opens the row.
- Open: outline instead of fill; fields; then Move up, Move down, Remove in one line. One row open at a time.
- New item opens at once with focus in its first field.
- Dragged row: panel colour, shadow, scale 1.02. Do NOT animate a CSS variable with motion: the light colour stays on the row after a theme change (seen in the mockup). Use a data attribute and CSS.
- Add is a full-width dashed button under the list, 48px.
- A row with an error opens itself and shows a red mark when closed. Hidden errors are not allowed.
- Simple rows with one control (email, collection pick, product pick) may keep the control visible in the line instead of opening, if it fits at 390px. Same grip, same look.

## TRAPS (all real in this code, each needs a test)
1. Drag fires `onReorder` on every swap. Keep the order local while dragging and call `onChange` ONCE on drop. Product pairs write to the database inside `onChange`.
2. Some callers use the index as key (collections page, Home collections, products, collage) and values can repeat or be empty. Drag needs stable unique ids. Hold them inside the component, so callers keep their `onChange(items)` contract. Typing in a row must not change its id or lose focus.
3. Product pairs: `reorderProductPairingAction` only moves one step up or down and the caller guesses what moved. With drag an item can jump several places. Replace it with one action that saves the whole order in one transaction. Server checks: admin session, ids are exactly this product's pairs, no duplicates, none missing. On failure the list returns to the old order and says why.
4. Closed rows still belong to the form. Hidden inputs (`name`, `getValue`) and fields inside a closed row must be submitted exactly as now. Hide, do not unmount, or keep the values in hidden inputs. `required` inside a closed row must not block submit silently.
5. Minimum and maximum counts stay: Home products and collage are exactly 4, so no Add and no Remove there.
6. Drag starts only from the grip (`touch-action: none` on the grip only). Scrolling the page with a finger on a row must still work.
7. Keyboard: Move up and Move down do everything drag does and keep focus on the pressed button. Announce the new position through an aria-live region. Respect reduced motion.
8. Buttons inside the list are `type="button"`.

## CALLERS (all of them, no exceptions)
- settings/header-nav-editor.tsx (menu links): name + path
- settings/footer-link-column-editor.tsx (service, legal, social): name + path
- settings/footer-emails-editor.tsx
- pages/home-page-editor-sections.tsx: collections, products, materials, collage photos. Materials drop the nested AdminCollapsiblePanel, the row is the panel now.
- pages/collections-page-editor-sections.tsx
- products/product-pairings-manager.tsx. Remove keeps its confirmation.
The name shown in a link row follows the language that is open; an empty name shows the placeholder already used in the field. Help texts that say "with the arrows" must say "drag".

## TESTS
- Component: the 8 traps above.
- Pairs action: reorder by several places; foreign id, missing id, duplicate id, no session are rejected and nothing changes.
- One e2e in the admin: drag a menu link, save, reload, order kept. Restore the order at the end.
- Update existing tests, keep what they check, and name every changed assertion in the PR.

## CHECK YOURSELF
At 390 and 1440, light and dark, open every caller: no horizontal scroll, all targets 44px on phone, nothing under the sticky bar. Put screenshots in the PR.

## RULES
- Files you may change: the component, its story and tests, components/synarava-cms/index.ts, the callers above, app/globals.css (list styles only), app/admin/actions/product-pairings.ts, docs/wiki/synarava-cms.md, both copies of the synarava-cms SKILL.md, tests and e2e. Anything else: STOP and ask.
- No schema change, no new dependency, no writes to production or Shopify.
- Never weaken, skip or delete a check. No --no-verify. After 2 failed attempts at one problem, stop and describe it.
- Do not commit artifacts/ or graphify-out/. The repository is public.
- Do not open the PR half done.

## PR TEXT
What changed, the 8 traps with the test name for each, changed assertions, screenshots, what you did not check.
