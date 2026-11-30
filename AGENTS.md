## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

When the user types `/graphify`, invoke the `skill` tool with `skill: "graphify"` before doing anything else.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- Dirty `graphify-out/` files are expected after hooks or incremental updates; dirty graph files are not a reason to skip graphify. Only skip graphify if the task is about stale or incorrect graph output, or the user explicitly says not to use it.
- `graph.json`, `GRAPH_REPORT.md`, and `manifest.json` are committed so another machine can `git pull` and run `graphify query` immediately. Local-only: `cache/`, machine paths (`.graphify_python` / `.graphify_root`).
- You MAY run `graphify update .` locally for queries.
- Before commit: restore graphify-out (`git restore --staged --worktree graphify-out`) OR never stage it (`git add -A -- . ':!graphify-out'`).
- Maintainer refreshes the graph in a separate PR titled `chore: refresh graphify` after merges to staging.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.

### graphify bootstrap

At the start of the first task in a session, run `scripts/setup-graphify.sh --check`.

- **Local agents** (Filesystem boundary): NEVER run install. If check fails, send one message to the user with what is missing and the exact fix command (`scripts/setup-graphify.sh` or `scripts/setup-graphify.sh --cli-only`), then continue the task without graphify.
- **Cloud agents** MAY run `scripts/setup-graphify.sh --cli-only` (CLI only; no merge-driver / hooks / graph build). Full setup (CLI + merge driver) is for humans / local clones: `scripts/setup-graphify.sh`.

## Filesystem boundary

- Never create, modify, move, rename, or delete any file or directory outside `/Users/kirylkrystsia/WebstormProjects/synarava-jewelry`.
- This prohibition includes the home directory, `/tmp`, system and application directories, adjacent repositories, Simulator data, global package locations, and Codex configuration directories.
- Do not install global tools or change operating-system, browser, Xcode, Simulator, shell, or IDE settings.
- Read-only inspection outside the project is allowed only when necessary for the task. All generated screenshots, traces, profiles, logs, and temporary artifacts must be written inside the project.
- If completing a task would require any write or mutation outside the project, stop and ask the user instead of requesting or attempting elevated access.

## Protected environment files

- Never read, search, print, copy, modify, rename, delete, or enumerate any file whose name starts with `.env`.
- Never use a wildcard or broad file-reading command that could include `.env*` files.
- The repository `PreToolUse` hook in `.codex/hooks/protect-env-local.mjs` must deny such tool calls before execution. Do not disable, bypass, rewrite, or work around this hook.
- Ask the user to enter secret values directly. Work only with variable names or redacted placeholders supplied by the user.

## Design and performance

- Treat visual ambition and runtime performance as one requirement, never a trade-off: a design is successful only when it remains fast, and performance work is successful only when it preserves the intended visual experience.
- Do not remove or flatten a rich interaction merely to make a device faster. Find an engineered alternative that retains the visual intent while reducing main-thread, paint, compositing, memory, network, or layout cost.
- For mobile and iOS, validate the actual interaction path. Prefer progressive enhancement, targeted fallbacks, and rendering strategies that preserve the effect's perceptual result rather than replacing it with a generic opaque surface.

## Visual and release guardrails

- Decorative / `aria-hidden` elements (watermarks, background ornaments) are exempt from contrast rules: do not change their color, opacity, or size for a11y/audit.
- Any visual change (CSS, colors, sizes, fonts, spacing) goes in a **separate PR** from logic/SEO/tests; the PR description must state before → after (measured values) and include a screenshot or computed style.
- A new e2e spec counts as working only if it actually runs in CI (job log shows `Running N tests`, not skipped). If CI only runs `smoke.spec.ts`, either wire the spec in or state honestly that it does not run in CI.
- One PR = one semantic task; do not pile unrelated fixes into large batches.

## Documentation hygiene

- Map of all docs, sections (wiki / runbooks / testing / adr / proposals / strategy / audits / history) and where a new doc goes: [`docs/README.md`](docs/README.md). Deferred work goes to the single register [`docs/tech-debt.md`](docs/tech-debt.md); hard-to-reverse decisions go to [`docs/adr/`](docs/adr/README.md). Do not add docs to the repository root.
- Treat documentation updates as part of Definition of Done. When a change makes product, architecture, setup, or operational documentation stale, update or remove the stale material in the same change.
- Do not preserve placeholders, superseded instructions, or descriptions of unimplemented future state as if they were current. Keep historical context only when it is explicitly labeled as history or captured in an ADR/history document.
- Before committing, review the documentation touched by or directly describing the changed behavior and make sure it matches the implementation.

## Shopify commerce model

- Treat Shopify as the source of truth for catalog and commerce capabilities. Verify the current official Shopify API and data model before implementing a commerce feature.
- Reuse Shopify-native resources, collections, metafields, metaobjects, and semantics whenever Shopify supports the capability. Do not create a parallel local commerce concept; local data may only act as an explicit projection, cache, or Synarava-specific editorial layer.
- Keep local projections synchronized with Shopify. When a Shopify capability requires approval or restricted access scopes, preserve the Shopify-native integration contract and surface the requirement instead of replacing it with an invented local substitute.
- **Conflict detect (hard rule):** dual full commerce stores (our + shopify); each entity holds a normalized Shopify-shaped window; strip technical noise with a **single** normalize used before save and before compare; deep-diff objects. Never maintain commerce field allowlists for detection. Skill: [`shopify-commerce-compare`](.agents/skills/shopify-commerce-compare/SKILL.md). Doc: [`docs/wiki/commerce-sync.md`](docs/wiki/commerce-sync.md).
- **Product admin working model:** Shopify skeleton + Synarava sections. The editor must expose every supported Shopify product field (verify pull/push field by field) and add Synarava-only settings in a separate UI cluster. Section tabs use `AdminSectionTabs` groups: **Shopify** (commerce + Sync) vs **Synarava** (CMS-only). Tab layout on the Shopify side should converge toward Shopify Admin’s product structure over time — see [`docs/wiki/product-data-ownership.md`](docs/wiki/product-data-ownership.md).

## synarava-cms

- Admin UI under `components/admin/` must reuse **synarava-cms** (`AdminTextField`, `AdminReadonlyField`, `AdminSelectField`, `AdminHrefField` / `AdminHrefControl`, `AdminCheckboxField` / `AdminCheckboxControl`, `AdminRichTextField` (default long copy; `AdminLongTextField` legacy), `AdminCollapsiblePanel`, `AdminPanel`, `AdminNavTree`, `AdminSectionTabs`, `AdminEntityList`, `AdminListWorkspace`, `AdminOrderedList`, `AdminIconButton`, `AdminSignalChip`, `AdminSortChips`, `AdminStatusBadge`, `AdminFieldShell`). Prefer imports from `@/components/synarava-cms`. Do not invent parallel raw field markup.
- Locale + section editors use the product shell: `AdminPanel.Header` (`adm-panel__header--ruled`) with `AdminLocaleTabs embedded`, then `AdminSectionTabs embedded` in `AdminPanel.Body`, content inset via `adm-inset-x`. Never a standalone tab strip or a second bordered card inside the locale frame — that strip draws its own border and climbs out of the frame.
- If the control does not exist in synarava-cms, add it there and use it. Do not ship a one-off header, tab row, or field.
- Sticky chrome uses shared rhythm (`.adm-band`, `--adm-inset-x` / Tailwind `px-adm-inset`, `.adm-band--sticky-radius`) — one horizontal gutter inside panels; no ad-hoc `px-*` / `py-*` on headers.
- Contract: [`docs/wiki/synarava-cms.md`](docs/wiki/synarava-cms.md). Skill: `synarava-cms` (`.agents/skills/synarava-cms/`, `.claude/skills/synarava-cms/`).

## Fixing a bug from an issue

For bots (and humans) closing a `bug`-labeled issue:

1. **Read the issue** end-to-end (where, steps, expected, actual, environment). Do not invent scope beyond it.
2. **Find and describe the root cause first**; no symptom patches. **Write a failing test first** that would have failed before the fix and reproduces the defect; then implement the **minimal fix** that makes it pass.
3. Open a **PR into `staging`** (never `main`) whose **title includes `(do not merge)`** and whose body includes **`Closes #N`** for the issue number.
4. **Never merge** the PR yourself — bot never merges; leave merge to a human or to the `automerge` label + required checks.
5. **Never touch production or real staging data** (no hit to `shop.synarava.com`, no prod/staging DB writes, no prod Shopify mutations, no reading secrets — see **Protected environment files**).
6. Follow sync rules in [`docs/history/sync-unification.md`](docs/history/sync-unification.md) / [ADR-0008](docs/adr/0008-sync-two-state-owner-model.md): **no automatic writes to Synarava data** — fetch / compare / show only unless a human Apply path is explicitly in scope.

## Executor bot limits

- Change only files the task needs. If it requires another file, or a layout/behaviour change outside the task: stop and ask.
- Never weaken checks to get CI green: do not change Playwright projects or CI conditions, do not use force/dispatchEvent/skip, do not lower thresholds, do not swap the browser engine. Adding a new test to CI is allowed only if the task asks for it.
- Do not add workarounds to production code only to make a test pass.
- At most 2 failed attempts per failing check. Then stop and report: the log, what you tried, your hypothesis, what is not verified.
- Do not call a cause established unless you reproduced it.
- After reporting "done", add no commits unless asked.

These rules do not cancel existing prohibitions elsewhere in AGENTS.md. Open PRs into `staging` with `(do not merge)` in the title; never merge yourself. Do not commit `graphify-out/`. Do not touch production, real databases, secrets, or the real Shopify store.

## Never suppress security checks

Do **not** ignore, suppress, or weaken security gates: `pnpm`/`npm` audit, secret scan, security lint, or CI Quality Gates security steps. Forbidden without a **written owner decision that includes an end date**: `audit.ignore` / `ignoreGhsas` / `ignoreCves`, `--ignore` on audit, lowered `--audit-level`, `continue-on-error` / `|| true` on audit or security steps, overrides to known-vulnerable versions just to silence the check. **Bots must not add or extend** the allowlist in [`.github/__tests__/no-security-check-suppression.guard.test.ts`](.github/__tests__/no-security-check-suppression.guard.test.ts). If a security check is red: **STOP**, describe the finding and options to the owner. Risk accept / temporary exception = **owner only**.

**Check for a patch:** `npm view picomatch dist-tags` and `pnpm audit --audit-level high --prod`. **Remove an expired/temporary ignore:** delete the GHSA from `pnpm-workspace.yaml` `audit.ignore`, remove the matching allowlist entry in the guard test, refresh the lockfile if needed, re-run audit. Process: [`docs/runbooks/deploy.md`](docs/runbooks/deploy.md#dependabot).

## Ship finished work (staging → main)

See [`ship-to-main`](.agents/skills/ship-to-main/SKILL.md) (canonical). Before push: `pnpm test:run` (pre-push hook).

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## ECC (Everything Claude Code)

Project-local ECC Cursor install is committed under `.cursor/` (skills, agents, commands, hooks, scripts, rules). Curated high-value skills are also copied to `.agents/skills/` so cloud `available_skills` injects them. Inventory and refresh notes: [`docs/wiki/ecc-skills.md`](docs/wiki/ecc-skills.md). Do not commit `.cursor/mcp.json` / MCP secrets.
