# Deploy Checklist — Synarava Jewelry

Translation rollout and recovery are documented in `docs/runbooks/translation-operations.md`; run its dry-run/backfill and live round-trip gates before enabling Shopify translation writes in production.

Список всего что нужно настроить перед деплоем в production.
Обновляй этот файл по мере того как что-то добавляется или закрывается.

---

## Environment Variables

### Обязательные (без них приложение не запустится)

| Переменная | Описание |
|-----------|----------|
| `DATABASE_URL` | PostgreSQL connection string |
| `ADMIN_USERNAME` | Логин для отдельного входа в `/admin/login` |
| `ADMIN_PASSWORD_HASH` | Хеш пароля админки. Генерить локально: `pnpm auth:hash` |
| `ADMIN_SESSION_SECRET` | Отдельный секрет для подписи admin-cookie. Минимум 32 случайных символа (валидируется при старте). Генерить: `openssl rand -hex 32` |
| `SHOPIFY_CUSTOMER_SESSION_SECRET` | AES ключ для customer-session / OAuth transaction cookies. Минимум 32 символа. **Ротация разлогинит всех покупателей** (ключ = `sha256(секрет)`). |
| `SHOPIFY_WEBHOOK_SECRET` | HMAC вебхуков Shopify. Длина не валидируется — значение выдаёт Shopify, его нельзя «удлинить». |
| `TRUSTED_PROXY_HOPS` | Опционально. Сколько прокси справа в `X-Forwarded-For` считать своими (по умолчанию `1`). На Railway обычно хватает `x-real-ip`; если перед приложением стоит CDN, поставьте `2`. |

Перед деплоем security-hardening: проверь, что `ADMIN_SESSION_SECRET` и `SHOPIFY_CUSTOMER_SESSION_SECRET` уже ≥32. Если customer-session секрет короче — либо удлини/замени осознанно (форс-логаут), либо временно ослабь валидацию. Миграция session-id — no-op; хеширование идёт в приложении (dual-read + lazy promote), без `pgcrypto`.

### Обязательные для коммерции

| Переменная | Описание |
|-----------|----------|
| `SHOPIFY_STORE_DOMAIN` | Постоянный домен `your-store.myshopify.com` |
| `SHOPIFY_STOREFRONT_PRIVATE_TOKEN` | Private Storefront API token (только server-side) |
| `APP_URL` | Полный URL витрины (`https://shop.synarava.com`). Канон для sitemap/canonical/OAuth |

Без этих трёх переменных корзина и чекаут падают с явной ошибкой конфигурации — Shopify единственный commerce backend, локального фолбэка нет.

### Для медиа (выбрать одно: S3 или локальное хранилище)

| Переменная | Описание |
|-----------|----------|
| `S3_REGION` | AWS регион (`eu-central-1`) |
| `S3_BUCKET` | Имя бакета |
| `S3_ACCESS_KEY_ID` | AWS access key |
| `S3_SECRET_ACCESS_KEY` | AWS secret key |
| `S3_ENDPOINT` | Опционально — для совместимых хранилищ (Minio, R2, etc.) |
| `S3_PUBLIC_URL` | Публичный origin бакета или CDN для `next/image` (`https://cdn.example.com` или публичный S3 endpoint) |

Видео storefront загружаются из карточек Home/About/Shared и требуют S3. `/admin/videos` перенаправляет на `/admin/pages`. Файлы идут **через приложение** (`POST /admin/api/videos` → PutObject), без browser→bucket CORS. Для Railway Bucket добавьте references на `REGION`, `BUCKET`, `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY`, `ENDPOINT`, а также `S3_FORCE_PATH_STYLE=false` и `S3_USE_PROXY=true`. Не задавайте `S3_PUBLIC_URL`: нативные Railway Buckets приватные, поэтому приложение отдаёт медиа по `/media/uploads/*` через защищённый server-side proxy. Лимит файла — 100 МБ.

### Опциональные

| Переменная | Описание |
|-----------|----------|
| `NEXTAUTH_URL` | Базовый URL (если не задан `APP_URL`) |

---

## Перед первым запуском

- [ ] Проверить версию релиза в `package.json` (`0.2.0` для текущего Railway-ready pass)
- [ ] Прогнать preflight локально: `pnpm lint`, `pnpm test:run`, `pnpm exec tsc --noEmit`, `pnpm build`
- [ ] Запустить миграции: `pnpm prisma:deploy` (на Railway это делает `deploy/railway.synarava-web.json` `preDeployCommand`)
- [ ] Сгенерировать `ADMIN_PASSWORD_HASH`: `pnpm auth:hash`
- [ ] Установить `ADMIN_USERNAME`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`
- [ ] Проверить что `/admin` редиректит на `/admin/login`, а после входа доступны все разделы

## ADR-0009 derive cutover (workingSnapshot → extras)

Production release for `20261026160000_derive_synarava_extras_drop_working_snapshot`: stop app/workers/webhooks, take a verified backup, deploy migration, run `scripts/db/verify-derived-window.mjs` (exit 0 required; missing archive = failure). Full pre/post commands and rollback policy: [`derive-synarava-state-release.md`](derive-synarava-state-release.md).

## Railway

Конфигурация **synarava-web** хранится в [`deploy/railway.synarava-web.json`](../../deploy/railway.synarava-web.json) (legacy Config as Code). В Settings сервиса Config File должен быть `/deploy/railway.synarava-web.json` — не корень репозитория, иначе новый `sku-api` подхватывал Next `pnpm build`/`start`.

- builder: `RAILPACK`
- build command: `pnpm build`
- pre-deploy command: `pnpm prisma:deploy`
- start command: `pnpm start`
- healthcheck: `/api/health`

Portable SKU API (`sku-api`): Infrastructure as Code partial в [`.railway/railway.ts`](../../.railway/railway.ts) — см. [`sku-api-railway-staging.md`](sku-api-railway-staging.md). Config as Code для новых сервисов deprecated ([Railway IaC](https://docs.railway.com/infrastructure-as-code)).

Для PostgreSQL в Railway выставить `DATABASE_URL` как reference variable на Postgres service, например `${{Postgres.DATABASE_URL}}`.

Railpack должен использовать стандартную установку из `package.json` и
`pnpm-lock.yaml`. Не задавайте кастомный `RAILPACK_INSTALL_CMD`.

### GitHub Packages (`@synarava`)

Mission Control (и другие потребители) тянут опубликованные пакеты
`@synarava/wiring-engine`, `@synarava/shell-kit` (и транзитивно
`@synarava/liquid-glass`) из **GitHub Packages**:

- registry: `https://npm.pkg.github.com` (org `synarava`)
- scope: `@synarava` — см. корневой `.npmrc` (`@synarava:registry=…`)
- auth: переменная окружения **`NODE_AUTH_TOKEN`** (PAT / fine-grained token с
  `read:packages` на пакеты org `synarava`)

pnpm **не** раскрывает `${NODE_AUTH_TOKEN}` из committed project `.npmrc`
([pnpm npmrc](https://pnpm.io/npmrc)). Перед install запишите auth в
user-level `~/.npmrc`:

```bash
export NODE_AUTH_TOKEN=…   # read:packages
node scripts/ensure-github-packages-auth.mjs
pnpm install
```

Или одной командой: `node scripts/pnpm-install-with-github-packages.mjs`
(по умолчанию `pnpm install --frozen-lockfile`).

Без токена install падает на private `@synarava/*` (workspace-пакеты вроде
`@synarava/sku-contract` от этого не зависят).

**Где задать `NODE_AUTH_TOKEN`:**

- локально / Cloud Agent — в окружении сессии, затем
  `node scripts/ensure-github-packages-auth.mjs`
- GitHub Actions — repository secret `NODE_AUTH_TOKEN` (workflow `ci.yml`
  пишет auth в `~/.npmrc` перед `pnpm install`)
- Railway (synarava-web) — variable на **build**, и
  `RAILPACK_INSTALL_CMD=node scripts/pnpm-install-with-github-packages.mjs`
  (стандартный install без этой команды не получит токен в `~/.npmrc`)

Не коммитьте сам токен.

### Dependabot {#dependabot}

`.github/dependabot.yml` открывает npm-обновления **в `staging`**, не в `main`:

- `target-branch: staging`
- `ignore: @synarava/*` (private GitHub Packages; токен в `dependabot.yml` не кладём)
- `open-pull-requests-limit: 3`
- группы только для **patch + minor** (production / development); **majors** — отдельные PR

Bot-PR Dependabot по-прежнему может не получить `NODE_AUTH_TOKEN` в CI. Предпочтительный путь: ручные батчи с staging (dev patch/minor → prod patch/minor → каждый major отдельно). Не мержить Dependabot-группы, которые смешивают major Prisma / Next с остальным.

`Automerge to staging` (label `automerge`): for Dependabot, only the **development-dependencies** group (patch/minor) may auto-merge, and only after required checks are green (Quality Gates, Storefront smoke, Path filter, SKU Quality Gates). Production-dependency groups and majors stay manual.

**Security audit — no suppressions (except dated owner exceptions).** Do not add `audit.ignore` / `ignoreGhsas` / `ignoreCves`, lower `--audit-level`, or wrap the CI audit step in `continue-on-error` / `|| true` unless the owner grants a **written** temporary exception with an **end date**. Bots must not invent or extend exceptions. Guard: `.github/__tests__/no-security-check-suppression.guard.test.ts` (allowlist + expiry; workflow weaken flags have no exceptions).

If `pnpm audit --audit-level high --prod` fails: escalate with real output and options. **Check for a patch:** `npm view picomatch dist-tags` and re-run `pnpm audit --audit-level high --prod`. **Remove a temporary ignore:** drop the GHSA from `pnpm-workspace.yaml` `audit.ignore`, remove the matching allowlist entry in the guard, refresh lockfile if needed, confirm audit is green. Current owner exception (if any) is documented next to `audit.ignore` in `pnpm-workspace.yaml` and in the guard allowlist.

### Версионирование релиза

- [ ] Перед production deploy поднять `package.json` `version` по semver.
- [ ] Для визуальных/UI изменений без breaking changes использовать minor (`0.1.0` → `0.2.0`).
- [ ] Для hotfix после production использовать patch (`0.2.0` → `0.2.1`).
- [ ] В git tag использовать формат `vX.Y.Z`, например `v0.2.0`.
- [ ] Убедиться, что GitHub CI прошел `check:version`, typecheck, lint, unit tests и build.
- [ ] В release commit включать `deploy/railway.synarava-web.json` (и при SKU-изменениях `.railway/**`), `prisma/migrations/**`, `docs/runbooks/deploy.md`, `docs/audits/2026-07-security.md` и кодовые изменения.

---

## Shopify

- [ ] Создать вебхук в Shopify Admin → Settings → Notifications → Webhooks (или через **Reconcile** / conflict check в `/admin`, которая регистрирует их автоматически при заданном `APP_URL`)
  - Events: `products/create`, `products/update`, `products/delete`, `inventory_levels/update`, `orders/paid`
- [ ] Buyer reviews are local (`ProductReview` + Admin → Reviews). No Shopify Product Review Syndication scopes required for storefront reviews.
- [ ] Для wishlist выдать Admin API scopes `read_customers` и `write_customers`; без них профиль работает, но сохранение товаров недоступно
- [ ] `orders/paid` требует `read_orders` (уже в review scopes); endpoint: `/api/shopify/webhooks/orders/paid` — idempotent receipt + decrement Synarava `stockOnHand` (no local Order store; cancel/refund do not restock)
- [ ] Запустить **Test Shopify connection**: он включает стандартный `product_review` metaobject и регистрирует отфильтрованные `metaobjects/create`, `metaobjects/update`, `metaobjects/delete` webhooks
- [ ] Скопировать секрет подписи вебхука в `SHOPIFY_WEBHOOK_SECRET`
- [ ] Прогнать **Reconcile** в `/admin` и убедиться, что каталог совпал по Shopify product ID/SKU/handle без конфликтов
- [ ] После смены payment settings — прогнать owner matrix в `docs/testing/payment-checkout-test-matrix.md` (Shopify рекомендует test order)
---

## Rate Limiting

Rate-limit хранится в Postgres (`RateLimitBucket`) и переживает несколько инстансов; in-memory `Map` в `lib/auth/rate-limit.ts` — только резервный фолбэк на время недоступности БД, не основное хранилище.

- [ ] Ничего дополнительно настраивать не нужно — таблица создаётся миграцией

---

## Безопасность

- [ ] `ADMIN_SESSION_SECRET` установлен и не менее 32 символов (приложение падает без него в production)
- [ ] `SHOPIFY_STOREFRONT_PRIVATE_TOKEN` и `SHOPIFY_ADMIN_ACCESS_TOKEN` никогда не заданы через `NEXT_PUBLIC_` переменную
- [ ] S3 бакет не публичный — доступ только через подписанные URL или Nginx/CDN
- [ ] Настроить HTTPS (Let's Encrypt / Cloudflare)
- [ ] Проверить заголовки безопасности: `curl -I https://your-domain.com` → должны быть `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`

---

## Инфраструктура

- [ ] PostgreSQL: выбрать хостинг (Railway, Supabase, Neon, RDS, etc.)
- [ ] Node.js: версия 20+
- [ ] Деплой платформа: Vercel / Railway / Fly.io / self-hosted
- [ ] Настроить `DATABASE_URL` с pooler если serverless (PgBouncer / Supabase pooler)

---

## После деплоя

- [ ] Открыть `/` — сайт загружается
- [ ] Добавить товар в корзину
- [ ] Дойти до `/checkout` — для гостя редирект на hosted Shopify checkout; для залогиненного Customer Account URL содержит `sso=silent`; при недоступном checkout — явная ошибка (не silent bounce на `/cart`)
- [ ] Войти в `/profile` через Shopify Customer Account (magic-link/OTP)
- [ ] Проверить что `/admin` **недоступен** без `ADMIN_USERNAME`/`ADMIN_PASSWORD_HASH`
