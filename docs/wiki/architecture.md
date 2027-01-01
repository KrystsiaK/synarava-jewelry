# Synarava Architecture

## Current routes

Public pages use locale prefixes from the storefront locale registry
(`/en`, `/pt`, `/ru`, …; see [storefront-locale-urls.md](./storefront-locale-urls.md)).
`/[locale]` is the home page; `/[locale]/shop` server-renders the first catalog page
(`listShopCatalogPage`, 24 cards) and appends further pages from
`GET /api/catalog/products` by cursor (filters/sort run on the server over at most
`CATALOG_CANDIDATE_CAP` candidates — see [proposal](../proposals/catalog-server-pagination.md)); `/[locale]/collections` and `/[locale]/collections/[slug]` present
curated groups; `/[locale]/products/[slug]` contains the product gallery, variant
selector and purchase controls. Buyer-facing reviews use local `ProductReview` rows
(PUBLISHED only on the storefront). The former `STOREFRONT_REVIEWS_VISIBLE` kill-switch
was removed when Shopify reviews were replaced by local moderation — PDP, account
Reviews, JSON-LD, and the Home/About **Worn by you** strip all follow the same
PUBLISHED-only contract. Home, About and products without reviews share one
selection (`pickBestReviews`: best rating first, one review per sender; three, About
five). Local `ProductReview` rows keep the visitor’s original title/body;
admin prepares `ProductReviewTranslation` rows for the other product content locales
(same EN/PT/RU set as product editors) before publish. A product's own reviews show the original with a “See translation”
link; reviews shown elsewhere appear only in the visitor's language and are left out
when that translation is missing. JSON-LD always uses the original.
Anonymous buyers may attach up to three photos (`ProductReviewPhoto`) via
`POST /api/reviews` (not Server Actions — keeps the global 12mb SA body limit).
Images are re-encoded to WebP in S3 under `reviews/<reviewId>/<uuid>.webp` and
served through `/media/review-photo/<photoId>` (PUBLISHED only) and
`/admin/api/review-photo/<photoId>` (admin session, any status). See [review-photos.md](./review-photos.md).
`/[locale]/profile` shows Shopify-owned customer data and orders. `/[locale]/about`, `/[locale]/about/manifesto`, service
pages, and CMS pages provide editorial content. `/admin` is the separate CMS and
commerce console.

## Data model strategy

### Commerce

The catalog ownership and synchronization contract is defined in
[`product-data-ownership.md`](./product-data-ownership.md). Shopify owns the
commerce projection; Synarava adds mirrored metafields and a protected
editorial layer. The admin product editor follows **Shopify skeleton +
Synarava sections**: surface and sync every supported Shopify field first
(verified field by field), then add Synarava-only CMS settings in a separate
tab group.

- `Product`
  - canonical sellable artifact
  - stores editorial copy, SEO, search summary, status, visibility
- `ProductVariant`
  - inventory-bearing variation
  - lets us support size/material/edition later without redesigning the model
- `ProductMedia`
  - ordered gallery separate from the main product record
- `Collection`
  - editorial and merchandising surface
- `ProductCollection`
  - explicit join for ordering products inside a collection

There is no local `Order`/`OrderItem` model. Cart, checkout, and order history are entirely
Shopify's — Shopify is the only commerce backend (see
[`docs/adr/0001-shopify-hybrid-commerce.md`](../adr/0001-shopify-hybrid-commerce.md)). An earlier local cart/checkout/Stripe path and
its models were removed once Shopify covered the same ground. Production `ORDERS_PAID` is handled
as an HMAC-verified, idempotent delivery (`ShopifyWebhookDelivery` claim) that also decrements
Synarava `ProductVariant.stockOnHand` for ordered variants (floor 0; cancel/refund do not
auto-restock). It is not a second Order store — see
[`payment-checkout-test-matrix.md`](../testing/payment-checkout-test-matrix.md).

### CMS

- `Page`
  - editorial pages like `Home`, `About`, and `Manifesto`
  - `content: Json` keeps the first CMS light while still supporting rich composition
  - the Home page uses explicit fields for Hero, Department pathway, Featured collections
    (EditShowcase), then **Worn by you** (published reviews strip; not a CMS visibility
    toggle — hidden when fewer than three PUBLISHED reviews), Material lexicon, Manifesto,
    and Final CTA; visibility for CMS sections is shared across locales while copy is localized
  - the About page order is Hero → AboutCopy → **Worn by you** → MovementStory (same
    published-reviews threshold as Home)
  - the Collections index (`collections`) uses Title/Excerpt/Hero for SEO and media, plus editable
    page-header copy, an ordered collection allowlist (same AdminOrderedList pattern as Home
    Featured collections; a saved selection renders only those collections in that order, and an
    empty selection keeps every published collection in catalog order), a shared collection-card
    CTA label (per locale; each card keeps its own href), a bottom callout
    (eyebrow, heading, button label/href), and the
    collection-detail buttons under the description — independently per locale.
    Empty locale values for dictionary-backed labels (card CTA, hero chrome, detail buttons,
    catalog heading) do not inherit English admin copy — the storefront uses that locale’s
    `messages` defaults instead.
  - Collection detail hero primary CTA uses per-collection Synarava `ctaLabel` (locale tabs on
    `/admin/collections/[id]`); empty falls back to Collections page `detailShopLabel`, then
    `collections.detail.shopProducts`. Editorial metaobject sync only — not a Shopify commerce field.
  - Collection detail (`/collections/[slug]`) reuses the shop catalog client for products:
    server-filtered pages, infinite scroll, and Featured sort = admin collection product order
  - Material lexicon structure (specimen count, order, images) is shared; locale rows only
    overlay text fields. Resolving a locale must never replace lexicon cards with Featured
    collections or otherwise change Home section composition by language
  - Storefront language switcher exposes Shopify-published registry locales only; admin may
    edit unpublished locales (e.g. Russian) without making them public
  - legacy Home records are resolved with compatibility defaults so adding visibility controls does not
    unexpectedly hide established sections; Department pathway remains opt-in
- `CollectionSection`
  - structured CMS blocks for collection detail pages
- `SiteSetting`
  - singleton-like global content: Header main links (`header-nav-v1`: ordered
    label + path), footer link columns (`footer-links-v1`: service / legal /
    socials), footer contact emails (`footer-contact-v1`), Shared screen
    chrome/footer/contact-CTA/cookie-consent label overrides (`storefront-copy-v1`),
    cart / checkout-handoff / login / Customer account page overrides (`commerce-copy-v1`, local only — not synced), account Orders buyer-action toggles (`account-orders-settings-v1`), and site-wide SEO defaults
    (`site-seo-v1`)
  - storefront rendering filters header/footer paths that no longer resolve
    (deleted page/product/collection); admin keeps the row and surfaces an error- `MediaAsset`
  - S3-backed asset registry shared by products, collections, pages, and users

### Auth

There is no shared `User` model and no RBAC layer — the site has exactly two, unrelated
audiences, each with its own auth mechanism:

- **Admin operators** authenticate against `ADMIN_USERNAME`/`ADMIN_PASSWORD_HASH` env
  credentials, not a database row. `AdminSession` (opaque token, HMAC-verified in `proxy.ts`)
  tracks the logged-in session. Every admin action guards on `requireAdminSession()` — there is a
  single admin role, not a permission matrix, because there is a single kind of admin operator.
  Password hashes use Node `scrypt` defaults today; raising cost parameters is a planned
  follow-up (requires dual-verify + rehash because existing `ADMIN_PASSWORD_HASH` values
  would otherwise stop verifying).
- **Storefront customers** authenticate via Shopify Customer Account OAuth
  (`lib/shopify/customer-account/`). The sign-in control is a full document
  navigation to `/api/auth/shopify`, which redirects to Shopify's hosted login.
  The email code is entered there. Shopify owns the customer identity, session,
  and OTP flow; this app stores only `sha256(cookieSessionId)` plus encrypted
  tokens — never the raw cookie id. A signed-out visit to `/profile` opens
  `/login` first, so OAuth is not started by a client-side fetch. A localhost
  start is sent to the public `APP_URL` before any cookie is set, because
  Shopify returns the browser to that callback host.

An earlier local email/password customer auth system plus an RBAC layer (`User`, `Role`,
`Permission`, `UserRole`, `RolePermission`, `UserSession`, `AuthAccount`, `VerificationToken`)
was designed but never wired to any real permission check, and was removed once Shopify Customer
Accounts made it redundant.

- `AuditLog`
  - mandatory for admin operations that mutate catalog or content; records `adminUsername` and
    `adminSessionId` — there being one admin role, "who" is enough, no permission to check.

## Admin information architecture

The implemented admin is intentionally small and task-focused:

- `Overview` — content/catalog summary and QA entry point;
- `Pages` — editorial CMS for all pages including Home and About;
- `Shared` — site-wide pieces: header and footer links (name + path, add/remove),
  contact emails, chrome/footer labels, the service-page contact CTA, and cookie
  banner / settings copy;
- `Meta` — site-wide SEO defaults and links to page/product SEO editors;
- `Shared` — also holds the product fit film (`site-videos.braceletFilm`);
- `Catalog` — products, Shopify taxonomy selection, synchronized tags, and product media;
- `Collections` — Shopify-linked grouping, merchandising, and primary storefront navigation;
- `Localization` — Shopify translation sync review;
- `Account` — the current administrator's session and operational controls.

There are no standalone Category, Tag, Department, Order, Customer, Staff, or
Role administration surfaces. Shopify owns the matching commerce concepts;
admin authentication has one operator role. The completed restructuring and
catalog cutover are recorded in
[`docs/history/2026-09-admin-shopify-refactor.md`](../history/2026-09-admin-shopify-refactor.md).

## Search and rendering

`/shop` filters, searches, and sorts on the server: the page renders the first
result page with `listShopCatalogPage`, and filter changes and further pages come
from `GET /api/catalog/products` (cursor). Selections are reflected in the URL.
Collection membership and product availability come from the local Shopify
projection.

The root layout reads cookies and request headers for locale, session, cart,
privacy, theme, and CSP nonce, so it renders per request. Admin and customer
account pages also render with request-specific data. CMS and Shopify mutations
revalidate affected localized storefront paths through
`lib/content/revalidate-storefront.ts`.
