# Storefront locale URL contract

Internal storefront destinations are **locale-prefixed** in the browser (`/pt/shop`, `/ru/collections/…`, `/en/…`, and any **Published** registry code such as `/es/…`). CMS and Shared link fields store the **locale-free** path (`/shop`); the active locale is applied at render time.

Languages come from **`StorefrontLocale`** ([ADR-0007](../adr/0007-languages-as-data.md)): admin editors see all non-deleted locales; the public switcher, sitemap, and hreflang list **Published** only. Draft URLs 404; Retired URLs 301 to the default language.

Bundled chrome dictionaries live in `messages/<code>.json` (`en`, `pt`, `ru`, plus `es` / `it` / `fr` for Romance launch). A registered locale without a catalog falls back to English per key.

## Добавление es / it / fr (владелец)

Языки — **данные** (`StorefrontLocale`), не код ([ADR-0007](../adr/0007-languages-as-data.md)). Миграцией или сидом в БД **не** добавляются. Словари `messages/es.json`, `messages/it.json`, `messages/fr.json` уже в репозитории.

1. **Draft.** Admin → Localization → Languages → добавить язык (`es` / `it` / `fr`) как Draft. `intlLocale`: `es-ES`, `it-IT`, `fr-FR`. Без `write_locales` Shopify остаётся read-only (сообщение из `language-lifecycle.ts`); язык можно готовить в Synarava.
2. **Перевод.** На списках Products / Collections / Pages — **Translate missing to \<язык\>** (только пустые поля; `localizedHandle` не трогает; пачками + Resume; общий AI-бюджет). По одному — Generate with AI. Слаги автоматически **не** генерируются.
3. **Проверка.** Сверить тон (luxury, usted / Lei / vous); Check Shopify при наличии scopes.
4. **Publish.** После публикации язык появится в переключателе, sitemap и hreflang. Draft на витрине **не** светится.

Полный чеклист: [`docs/runbooks/translation-operations.md`](../runbooks/translation-operations.md) → «Adding a new language».

## Helpers (`lib/i18n/routing.ts`)

| Helper | Role |
|---|---|
| `localePath(locale, path)` | Prefix a path; idempotent if the path already has a locale segment |
| `storefrontHref(locale, href)` | Same for CTA/nav hrefs; leaves `http(s):` and `mailto:` alone |
| `stripLocalePrefix(path)` / `toLocaleFreeHref(href)` | Catalog / Admin matching and CMS normalization |

Prefer these helpers over string concatenation. Nav, product cards, home hero CTA, final CTAs, related products, and CMS `ctaHref` values must go through them so locale pages never drop to bare `/shop`.

## AdminHref

- Validates `/pt/shop` (and any registered locale prefix) as the same destination as `/shop` when that route exists.
- Commits **locale-free** values (shared across languages).
- Optional `locale` prop: picker detail lines show the editor-locale preview.

## SEO

`buildAlternates` / page `openGraph.url` use `localePath` so canonical, hreflang, and `og:url` stay on the active locale’s URL. Alternates omit Draft and Retired locales.
