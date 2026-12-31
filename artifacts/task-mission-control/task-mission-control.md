# Mission Control: a simple Status screen, a readable Map, only real data

## GOAL
The owner opens /admin/mission-control and understands in five seconds: what works, what is broken or not set up, and what to do, step by step. Everything the hub can do today is still there.

Read first: docs/runbooks/mission-control-hub-plan.md section 0 and docs/adr/0005 and 0006. The hub stays read-only. No new dependency, no new table, no new process, no action buttons, no inputs for keys.

## PICTURES (approved by the owner)
- simple-1440-light.png, simple-1440-dark.png, simple-1024-light.png: the Status tab.
- map-1440-light.png, map-1440-dark.png: the Map tab. TWO differences from the picture: its left column is gone (that content now lives on Status), and the right panel opens only when a node is clicked.
- map-390-light.png: the phone. One column, no canvas, same content.
The pictures give the look. The admin top bar and side menu are not drawn and do not change. Numbers, times and the two "example" problems in the pictures are placeholders: never hardcode them.

## START
`git fetch origin`, new branch `feat/mission-control-simple` from origin/staging. One PR into staging. Do not merge it. Separate from any other open PR.

## A. Two tabs
Header: title, "Production|Staging · checked N minutes ago", tabs Status (default) / Map, the existing Prod/Staging link switch. The stale-checker warning stays and is visible on both tabs.

## B. Status tab
1. One summary card. The sentence is built from the data: all fine / N things not set up / N things broken. Never say fine when the checker is stale or has never run.
2. Left list, built from config and statuses, empty groups hidden: "Broken" (warn, down), "Set up" (unknown, or missing keys), "Working" (ok), "Not measured" (reference and placeholder nodes). Each row: name and one plain line from the real status. Every one of the 33 nodes is reachable from this list ("Not measured" may be collapsed by default with a count).
3. Right panel for the selected row, default = the first broken or not set up one: name, state, link out; "What it does"; "What is happening now"; "How to set it up" (numbered steps) when something is missing; the existing fix hint and "Copy prompt" when broken; counters, Upstream, Downstream, Documentation.
4. For Analytics the panel also keeps everything the node dialog shows today when connected: issue list, GA weekly summary, top sources and pages, Copy report, data-as-of notes and notices.
5. One panel component used by both tabs. Do not keep a second copy in the dialog.

## C. Static text in the config
Add optional `about` (one sentence) and `setup` (steps: title, where, envName?) to wiring-config.json nodes, typed and tested. `about` for every node. `setup` for:
- analytics: CLARITY_API_TOKEN (Clarity, Settings, Data Export); GA_PROPERTY_ID (GA4 Admin, Property settings, numeric id); GA_SERVICE_ACCOUNT_JSON (Google Cloud service account, added to the property as Viewer); paste all three into the Railway collector service, Variables.
- Telegram notifications: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID on the same service.
Check every step against docs/runbooks/mission-control-collector-railway.md and the README. English.

## D. Which keys are missing
Only the collector knows. On each run it stores the NAMES (never values, never parts of values) of missing variables in the existing `counters` JSON: GA and Clarity ones on the `analytics` row, Telegram ones on the `site-health` row. The hub reads them from the stored rows. No stored information yet = "Not checked", not "missing". Keep the names out of the generic counters grid. Test that no value can end up in the row.

## E. Only real data
1. Today live-snapshot.ts returns MISSION_CONTROL_FLOW_STATUS_FIXTURES: the animation on the map is invented. Read the real rows with readServiceFlowStatus. No row = a still line.
2. Placeholder nodes get no fixture statuses. Show "Not built yet". Remove the DEMO banner. Fixtures may stay for stories and tests.
3. Tests in live-snapshot.test.ts that expect the db/products/sentry fixture rows change on purpose. Say so in the PR.

## F. Map tab
Keep React Flow, drag, saved positions, reset, Fit view, Focus, Find node, fullscreen, hide, hover highlight.
Today the nodes are unreadable: groups are 900px wide and far apart, reference groups start collapsed. Fix: all groups expanded by default; groups in 4 columns x 2 rows as in the picture, about 260px wide, nodes in one column inside; bump `version` in wiring-config.json so old saved positions reset. At 1440x900 node names must be readable right after opening (at least 12px on screen).

## G. Look
Same glass language as /admin/collections and the new Pages: pearl background, white cards with 20px radius, coral-pink primary button. No beige, gold, bronze, violet or background grid. Light and dark. Reuse synarava-cms and existing tokens. Delete the old `mc-` CSS that nothing uses any more.

## H. Tests and docs
- Update hub, canvas and modal tests for new markup, keeping what each one checks. Name every changed assertion in the PR.
- New tests: list grouping and summary sentence (ok, warn, down, unknown, stale); all 33 nodes reachable; missing keys shown by name; flows come from the database rows.
- One e2e: open the page, switch tabs, select a row, no horizontal scroll at 390, 1024, 1440.
- Add one dated line to "Owner yeses" in the hub plan: Status tab + Map layout. Update the manual test cases if Mission Control is there.

## Answers to likely questions
- Should the hub save keys or call Google/Clarity/Telegram? No.
- A new table for setup state? No, use counters.
- Sentry, database or sku-api live probes? Not in this task.
- Alert when the collector itself is silent? Not in this task.
- Phone design? One column, as map-390-light.png. Nothing more.

## RULES
- Files you may change: components/admin/mission-control/**, lib/mission-control/**, app/admin/(admin)/mission-control/**, app/globals.css, components/synarava-cms/** (only if a brick is missing), the tests and docs named above. Anything else: STOP and ask.
- Never weaken, skip or delete a check. No --no-verify. After 2 failed attempts at one problem, stop and describe it.
- No writes to production or to Shopify. No schema change.
- Do not commit artifacts/ or graphify-out/. The repository is public.
- Do not open the PR half done.

## PR TEXT
Answer A to H, each with the file or test that proves it. Attach screenshots: Status and Map, light and dark, at 1440 and 1024; phone at 390.
