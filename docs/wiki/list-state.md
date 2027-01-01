# Shared list-state

One schema-driven codec for admin and storefront list filters. Adding a filter = one schema entry. No duplicated parse/serialize logic.

## Layout

| Layer | Path | Role |
|---|---|---|
| Core (pure TS) | `lib/list-state/` | `ListStateSchema`, field helpers, `parseListState` / `serializeListState` |
| React | `components/shared/list-state/` | `useListState(schema, adapter)`, admin + site adapters |
| Domain schemas | e.g. `lib/admin/products-list-state.ts` | Concrete field lists per surface |

URL is the source of truth. Invalid / unknown values whitelist-drop to defaults. Pagination `cursor` is never part of a schema (refetch page 1 on restore).

URL writes are adapter-owned (never both):

- **Admin** → `history.replaceState` only (no Next soft-navigation).
- **Site** → `router.push({ scroll: false })` only (Back undoes a filter; App Router owns the entry).

## Adapters

- **Admin** (`createAdminListStateAdapter`): URL + versioned `sessionStorage` restore when the URL has no schema params. `clear()` resets URL and storage. All storage access is try/catch.
- **Site** (`createSiteListStateAdapter`): URL only — shareable / SEO-clean; no storage restore. Canonical, robots, and hreflang stay unchanged.

## Admin list survey (filters)

| List | Has filters? | Status | Why |
|---|---|---|---|
| Products (`ProductsCms`) | Yes — q, status, category, collection, sort | **Migrated** | Was five `useState`s lost on navigation; now shared schema + admin adapter |
| Collections (`CollectionsCms`) | Status tabs only | Skipped | Full in-memory list; the status tab is a short-lived view, not worth a URL |
| Pages (`PagesCms`) | No | Skipped | Full in-memory list + row actions only |
| Fit film (`FitFilmEditor` on Shared) | No | Skipped | Form editor, not a filterable list |
| Translations / languages | No list filters | Skipped | Panel/config UI, not a catalog-style list |
| Orders | N/A | Skipped | No admin orders list route under `app/admin/(admin)/` |
| Mission Control / meta / shared | N/A | Skipped | Dashboards / editors, not filterable entity lists |

When a new admin list gains search/status/sort controls, add a domain schema next to that feature and wire `useListState` with the admin adapter — do not reintroduce local filter `useState`.

## Storefront

Shop and collection catalogs (`ShopPage`, `CollectionProductsCatalog`) and their filter bars share one URL writer: `useListState` + the **site** adapter (`lib/catalog/shop-list-state.ts`). No bare `history.pushState` and no local filter `useState` mirror.

- URL-only (no session/localStorage restore); legacy `synarava:shop-filters` is cleared on mount.
- Site writes via `router.push` so Back undoes a filter (stays on the catalog) and App Router owns the history entry for product → Back.
- Pinned collection on `/collections/[slug]` stays out of the query string via hook `pinned`.
- Scroll / loaded pages stay in `lib/catalog/catalog-view-cache.ts` (not list-state).
- URL snapshot tests in `lib/catalog/__tests__/shop-list-state.test.ts` lock shareable query identity.
- Catalog queries / SEO (canonical, robots, hreflang) are unchanged.
