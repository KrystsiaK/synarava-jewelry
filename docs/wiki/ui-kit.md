# Synarava UI Kit

## Design intent

The UI kit must support all Stitch surfaces with one shared vocabulary:

- museum/editorial composition
- high-contrast serif headlines
- restrained grotesk utility labels
- mono metadata
- hard edges over soft ecommerce pills
- glass, linen, charcoal, and couture-red surfaces

## Foundation tokens

These tokens live in CSS variables and should remain the only source of truth:

- colors
  - `--color-linen`
  - `--color-stone-beige`
  - `--color-charcoal`
  - `--color-couture-red`
  - `--color-cta` — primary button (light `#a6192e`, dark `#c41e3a`)
  - `--color-garnet` — primary button hover, hero cut and eyebrow (`#7f1424`)
  - `--color-muted-ink`
  - `--color-glass`
  - `--color-glass-strong`
  - `--color-border-subtle`
  - `--color-border-soft`
- type
  - `--font-sans` — Hanken Grotesk variable (`latin`, `latin-ext`, `cyrillic-ext`), `display: swap`
  - `--font-serif` — Newsreader variable normal+italic with optical sizes (`latin`, `latin-ext`), `display: swap`.
    Display titles use weight 300 (`.type-display`)
  - `html:lang(ru)` switches `--font-serif` to Cormorant Garamond: Newsreader has no Cyrillic. Not preloaded
  - `--font-mono`
  - `--font-size-label-caps`
  - `--font-size-label-mono`
  - `--tracking-label-caps`
  - `--tracking-label-mono`
  - `--tracking-brand`

Root layout (`app/layout.tsx`) owns `next/font` loading. Prefer the variable
files over static weight lists so LCP does not pull one file per weight×style.
Hanken has no basic `cyrillic` subset on Google Fonts — only `cyrillic-ext` —
so Russian body copy may still fall back for some glyphs; Cormorant covers
display Cyrillic.
- layout
  - `--spacing-page-x-mobile`
  - `--spacing-page-x-desktop`
  - `--spacing-gutter`
  - `--spacing-section`
  - `--spacing-footer-y`
- effects
  - `--blur-panel`
  - `--blur-glass`

## Core primitives

These primitives should be used across all screens:

- `CapsLabel`
  - utility eyebrow, section name, status label
- `MonoMeta`
  - archive numbers, prices, timestamps, product codes
- `DisplayHeading`
  - every large storefront serif title (heroes, PDP, shop, collections)
  - owns fit-by-longest-word: never mid-word-break; shrink type to the measure instead
  - owns punctuation wrap for reveal/fit titles via `displayTitleWords` (adapter over `lib/text/glue-orphan-punctuation.ts`)
  - plain product titles outside DisplayHeading use `formatDisplayTitle` (same shared NBSP glue)
  - do not add `overflow-wrap: anywhere` / `break-all` on display type; do not rebuild titles with raw `.type-display`
- Orphan punctuation (global text layer)
  - Shared helper: `lib/text/glue-orphan-punctuation.ts` — NBSP-glue before orphan marks (`·`, bullets, dashes, etc.)
  - Choke points: `RichText` (storefront + admin preview), i18n `t`/`plural` interpolate, DisplayHeading / `formatDisplayTitle`, string children on `BodyLead` / `CapsLabel` / `MonoMeta` / `EditorialHeading`
  - Render-time only (not storage / Shopify sync). Optional CSS `text-wrap: pretty` on `.rich-text` is defense-in-depth, not the primary fix.
- `EditorialHeading`
  - large serif display heading; for narrow `max-w-[Nch]` heroes use `DisplayHeading` + `text` (fit)
- `BodyLead`
  - intro paragraph with generous line-height
- `ArtifactPanel`
  - glass or framed information card
- `ArtifactButton`
  - shared primary/secondary CTA styling for buttons and links; the red primary variant always has white text
  - `PrimaryCtaButton` uses the same primary styling for magnetic editorial links and form actions
- `MediaFrame`
  - image wrapper with optional mirrored crop, overlay, caption
- `DividerOrnament`
  - hairline section divider with a single accent diamond in the pause
- `InfoList`
  - compact label/value list for PDP and admin sidebars

## Screen composition rules

### Product detail

- hero split layout
- mirrored media fragment
- one product info panel
- one semantic/story panel
- one related pairing gallery
- **First screen:** `--first-screen-height` in `app/globals.css` defaults to `100svh − nav`; when `#main-content` has a layout marquee child it becomes `100svh − nav − marquee`. Home hero (marquee present) and ProductHero on `lg+` share that token so Add to cart stays in the first viewport without a second fold budget.

### Collection detail

- collection hero
- editorial lead block
- repeated alternating `media + text panel` sections
- product rail driven by the same product cards used elsewhere

### Collections index

- unified search canvas
- collection cards and product cards share one spacing scale
- filters and search controls use the same field primitives as admin

### Manifesto and home

- built from `Page` content blocks using the same primitives
- no one-off bespoke components if a primitive composition can express it

## Admin UI kit extension

The admin should reuse the same foundations, but with denser information:

- `AdminShell`
- `AdminSidebar`
- `DataTable`
- `EntityHeader`
- `FieldGroup`
- `AssetPicker`
- `StatusBadge`
- `PermissionMatrix`

Admin **form** controls live in **synarava-cms** (`@/components/synarava-cms`) — not in this storefront UI kit. See [`./synarava-cms.md`](./synarava-cms.md).

Cross-surface chrome that both admin and storefront need (e.g. ephemeral toast) lives in `components/ui/` — see [`./ephemeral-toast.md`](./ephemeral-toast.md). Do not put shared toasts inside synarava-cms.

## Implementation rule

Before building pages, implement primitives first and compose screens from them. If a page needs a unique visual pattern, promote it into a reusable component instead of embedding raw markup into one page file.

### Where new UI goes

| Need | Put it in |
|------|-----------|
| Admin form field / panel / list chrome | synarava-cms (`components/admin/shared` + re-export) |
| Shared admin+storefront surface (toast, modal shell, tooltip) | `components/ui/` |
| Storefront-only editorial section | feature folder under `components/` (`home/`, `shop/`, …) composing `components/ui` primitives |
