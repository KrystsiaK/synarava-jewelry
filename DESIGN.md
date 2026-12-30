# Design System: Synarava

## 1. Visual Theme & Atmosphere

A restrained luxury system with two related expressions. The public storefront is an image-led porcelain editorial experience with couture pacing; the admin is a calm console built for repeated work. Dark mode uses graphite surfaces for low-light work sessions, while light mode uses neutral porcelain and mineral-gray layers for daylight work. Both retain precise typography and quiet, state-driven motion. Champagne signals operational state in the admin; couture red provides the storefront's sparing editorial accent.

## 2. Color Palette & Roles

- **Dark canvas** (#090807) / **Light canvas** (#F2F1EE) — Admin background.
- **Dark panel** (#141312) / **Light panel** (#FFFFFF) — Panels, cards, and form blocks.
- **Elevated charcoal** (#1D1A18) / **Elevated mineral** (#ECE9E3) — Hovered and selected surfaces.
- **Dark primary ink** (#F4EFE7) / **Light primary ink** (#211D19) — Primary text.
- **Dark secondary ink** (#B8AEA1) / **Light secondary ink** (#675E55) — Secondary text and descriptions; both meet WCAG AA on their canvas.
- **Hairline Bronze** (rgba(214, 190, 150, 0.18)) — Borders and structural dividers.
- **Champagne Signal** (#D8B66A dark / #7B5B1C light) — Single accent for primary actions, focus, active nav, and published state.
- **Garnet Risk** (#B94A48) — Destructive/error state only.
- **Glass gradient** (`linear-gradient(120deg, #cf430c, #d81f4f 55%, #a6192e)`) — Primary glass buttons. White text on this gradient meets 4.5:1.
- **Glass icon / arrow / selected border** (`linear-gradient(120deg, #ff9a3d, #ff5a5f 50%, #d81f4f)`) — Icon tiles, arrows, and selected card borders.
- **Glass shimmer** — Light: ink, `#ff7a2f`, `#e8265a`, ink. Dark: light ink, `#ffa25f`, `#ff5f86`, light ink.
- **Glass focus ring** — Light `rgba(226, 85, 12, 0.45)`. Dark `rgba(255, 138, 76, 0.55)`.
- **Glass selected shadow and button glow** — `rgba(216, 31, 79, 0.45)`.
- **Glass panel shadow** — Light `0 30px 80px -30px rgba(120, 40, 20, 0.28)`. Dark unchanged.
- **Glass selected background** — Open review. Light `rgba(255, 106, 61, 0.12)`. Dark `rgba(255, 122, 61, 0.18)`.
- **Glass mark** — Light `#e2550c`. Dark `#ff8a4c`.
- **Glass mark ink** — Light `#a83a06`. Dark `#ffb185`. Reduced-motion `.adm-glass__val--after` uses this solid ink.
- **Glass dialog backdrop** — Keep the existing radial shapes. Light: `#ffb38a`, `#ff9a9a`, `#ffc9a0`, `#ffd9c9` on `#f8d3c8`. Dark: `rgba(255, 138, 61, 0.35)`, `rgba(232, 38, 90, 0.3)`, `rgba(255, 110, 70, 0.25)` on `#0c0a0a`.
- **Glass page canvas** — Localization and Reviews in light mode sit on a flat `#f5f6f8` canvas: no beige, no grid.

The public storefront uses flat cool pearl (#F5F6F8, tinted sections #ECEEF1) in light mode: no cream, beige or warm gradients, and no grid or tiled-pattern backgrounds anywhere. Cinematic image-led hero sections may remain dark in either preference when the photography requires it; navigation must always maintain readable contrast over those sections.

## 3. Typography Rules

- **Admin UI:** Hanken Grotesk for labels, headings, body, controls, counts, slugs, metadata, and status chips.
- **Admin Data:** No monospace typography in admin. Codes and slugs use the same sans family with weight, size, and color for hierarchy.
- **Hierarchy:** Product UI uses fixed rem scale. Headings stay controlled; numbers may be larger when they act as scan anchors.
- **Banned In Admin:** Monospace typography, decorative serif labels, neon accents, pure black, low-contrast gray metadata, fake terminal noise.

## 4. Component Stylings

- **Buttons:** Admin controls use an 8px radius, visible focus rings, and subtle press feedback. Storefront discovery links and filter controls use square, hard-edged geometry.
- **Panels:** Dark graphite fills with a single hairline border. Use panels for grouped editing and status contexts, not decoration.
- **Inputs:** Label above, error below, dark inset field, AA placeholder contrast, champagne focus ring. Guidance appears in compact help popovers, never as loose paragraph text beneath fields.
- **Status Badges:** Published and draft states must be visually distinct but not loud.
- **Navigation:** Left rail on desktop, compact horizontal nav on mobile, active item marked by champagne accent and surface change.

## 5. Layout Principles

Admin screens use a persistent shell, clear page headers, responsive grids, and form sections that map to CMS concepts: identity, publishing, media, taxonomy, and editorial copy. Avoid nested cards and avoid hiding important state inside subtle text.

## 6. Motion & Interaction

Transitions stay between 120ms and 220ms, mostly color, opacity, and transform. Buttons press down subtly. Reduced motion removes non-essential transitions. Loading states should use progress/skeleton treatments rather than centered spinners.

Theme preference supports Light, Dark, and System. A visitor who has not chosen one sees Light, whatever their device setting. The choice is persisted in the `synarava-theme` cookie, applied before hydration to prevent a wrong-theme flash, and shared by the storefront, checkout, profile, authentication, and admin console. Theme controls must remain available on every route and in the admin mobile drawer.

## 7. Storefront Shop Experience

The shop should read as an editorial progression before it becomes a utility surface: cinematic hero, newest product rail, conditional Shopify best-selling rail, exact taxonomy category grid, then the complete filterable archive. Do not fabricate a popular section when Shopify ranking is unavailable.

- **Discovery:** Use large serif headlines, generous vertical pacing, hairline dividers, and image-led cards. Product rails scroll horizontally with snap behavior; taxonomy categories resolve into a responsive image grid.
- **Product imagery:** Let photography carry the cards. Light theme uses a soft rose-burgundy media scrim drawn from couture red (`#a6192e`) — intentional brand darken with ivory title/meta, never a muddy black veil or a bleached champagne wash (especially on always-visible mobile cards). Dark theme keeps the restrained charcoal lift for white title/meta. Hover scaling stays slow and slight.
- **Home product edit:** Four equal image frames share one baseline and a consistent metadata rhythm. The oversized editorial heading leads, a short thesis supports it, and a quiet underlined catalog link closes the section after the grid.
- **Archive:** Visually separate discovery from the denser archive while keeping the porcelain canvas continuous. Merchandising collections are a filterable rail; exact Shopify taxonomy categories remain a distinct facet.
- **Interaction:** Archive filters update results and the URL in place so the shopper keeps their reading position. Discovery calls to action may smoothly advance to the archive after setting the corresponding filter.

## 8. Admin glass

Glass is the direction for the admin. New and reworked screens use it through library bricks under `.adm-glass` (`components/synarava-cms/views/glass/`, tokens in `views/glass/adm-glass.css`, pulled into `app/globals.css` via `@import`). The rest of the admin moves only when the owner says so.

Shopify ↔ Synarava conflict and preview dialogs use the glass presentation. That surface uses warm multi-stop gradients, frosted glass, and soft glow. The same glass tokens and chrome also apply to **Admin → Localization** (`/admin/translations`) and **Admin → Reviews** (`/admin/reviews`).

## 9. Anti-Patterns (Banned)

No neon terminal green, no violet, no AI-purple gradients, no pure black, no generic SaaS metric theatre, no low-contrast charcoal text on dark backgrounds, no decorative motion, no centered marketing hero patterns inside admin, no invented publishing metrics. Violet is banned with no exceptions.
