# PR 650: three fixes before merge

The architect ran PR 650 locally with a real admin login. Dragging, Move up/down, save and reload work. Row height, phone width and 72 tests are fine. Three real defects remain. Fix them on `feat/ordered-list-drag`, push to PR 650, do not merge.

1. **An error row locks the whole list.** `shownOpenId = errorId ?? openId` in `admin-ordered-list.tsx`. On Pages > Home > Materials with two materials that both have a warning, row 1 stays open forever: pressing row 2 does nothing and row 1 cannot be closed. So the second material cannot be edited at all.
   Wanted: an error opens its row once (when the error appears, or when the save is refused). After that the owner opens and closes any row. The red mark stays visible on closed rows.
   Test: two rows with errors, press row 2, row 2 is open and row 1 is closed; press row 2 again, all closed, both marks visible.
2. **Hydration error on every page with a list.** Row ids come from `crypto.randomUUID()` inside the first `useState`, so server and browser get different ids. React logs "A tree hydrated but some attributes didn't match". Ids of the FIRST render must be the same on both sides (`useId()` plus the index). New rows may keep a random id.
   Test: render on the server, hydrate, no console error.
3. **The first row is hidden under the sticky tabs.** Open `/admin/shared#shared-header` at 1440x900: the browser stops with the row "Home" under the tab bar, so its grip cannot be grabbed. The sticky block is about 114px high, the sections only have `scroll-mt-24` (96px) and the list header is above the first row. After opening the link the list label and the first row must be fully visible, at 1440 and at 390.
   This is also why `e2e/admin-ordered-list.spec.ts` FAILS with a real login (expected "Shop", received "Home"). After the fix, scroll the list into view in the test and drag below the middle of the second row. Do not weaken its checks.

Rules: touch only files already in PR 650 plus the section wrappers that own the scroll offset. No new mechanism. You have no admin login: write "not run" for the e2e, the architect runs it.
