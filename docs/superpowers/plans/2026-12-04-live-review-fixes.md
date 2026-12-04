# Live review fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the 11 Important defects and the cheap Minor ones four browser reviewers verified on the live app, without regressing the features they sit on.

**Architecture:** Four phases, one PR each: layout, state honesty, resilience, payload. Layout is CSS and markup only. State honesty adds two small read paths (viewer vote, today's cooked) and passes the dish id into the Ask panel. Resilience adds a router catch-all and a global 401 handler. Payload reduces what the board and home fetch and lazy-loads below-the-fold images.

**Tech Stack:** Vue 3 + Tailwind 4, Express 5, Flutter 3.50, shared i18n.

**Spec:** the four review reports in `C:\Windows\Temp\opencode\review\agent-{a,b,c,d}.md` (external, not committed).

## Global Constraints

- Every fix must be reproducible from the reviewer's reproduction steps; no speculative changes.
- New copy in both `en.json` and `vi.json`, identical placeholders, correct Vietnamese diacritics.
- No new runtime dependency. No database schema change.
- Vue and Flutter keep the same behaviour where both have the screen; a Vue-only screen states that in the commit message.
- Each phase leaves `npm test`, `npx vitest run` and `flutter test` green.

## Review Focus

- The filter panel becomes an overlay; it must still be keyboard-reachable, close on Escape, and not clip inside the viewport at 390 px.
- A fix for the long-name grid overflow must not shrink normal cards or change the fixed 300/320 px height.
- Loading vote and cooked state adds two requests to dish detail; they must not block the first paint and must fail silently to "unknown", never to a wrong label.
- The 401 handler must not loop, and must not log out on a public endpoint's expected 401 (`/api/ai/status` for guests).
- Lazy loading must not blank the first rail on a slow connection.

---

## Phase 1: Layout defects (Vue)

**Files:**
- Modify: `web_ui/src/assets/css/base.css` (remove the universal `position: relative`)
- Modify: `web_ui/src/views/dishes_view.vue` (grid base column, keyword empty state)
- Modify: `web_ui/src/views/dish_detail_view.vue` (comment text wrapping, ingredient order)
- Modify: `web_ui/src/views/home_view.vue` (aside `align-self`)
- Modify: `web_ui/src/components/navbar.vue` + `web_ui/src/assets/css/theme.css` (signed-in tools under 1024 px)
- Modify: `web_ui/src/router/index.js` (document title per route)
- Test: `web_ui/src/assets/js/dish_filter_state.test.js`, new `web_ui/src/views/dishes_view.test.js`

**Fixes:** A1 filter panel overlay, A2 grid overflow at 390 with long names, C3 comment overflow, B1 header overlap signed-in, B7 aside stretch, B6 missing page titles, A5 keyword empty state, C9 ingredient order, plus the sort badge (A4).

- [ ] **Step 1:** In `base.css`, scope the universal positioning rule: remove `position: relative` from `*, *::before, *::after` (keep box-sizing and the rest), or wrap the file's declarations in `@layer base`. Verify the filter panel computes `position: absolute`, the board does not move, and no other component that relied on the rule breaks (spot-check admin tables and the Ask panel).
- [ ] **Step 2:** In `dishes_view.vue` add `grid-cols-1` to the grid `<ul>` so the base track is `minmax(0, 1fr)`. Reproduce with a 101-character dish name at 390: `scrollWidth` must equal `innerWidth` before and after removing that dish.
- [ ] **Step 3:** Add `overflow-wrap: anywhere` to comment body and to `.row-line` text. A 1000-character unbroken body must keep `scrollWidth` at the viewport.
- [ ] **Step 4:** Navbar under 1024 px signed in: hide the Cookbook text label, keep an icon with `aria-label`, and keep the link reachable. Verify no overlap at 390 and 768 by comparing element rects.
- [ ] **Step 5:** Home aside gets `align-self: start` (or the grid `items-start`) so "Dish of the day" stops stretching.
- [ ] **Step 6:** Router `afterEach` sets `document.title` from the route meta/h1: dish detail must show the dish name. Keep the existing suffix.
- [ ] **Step 7:** Keyword empty state gets a "Clear search" button that removes `q` and keeps filters/pantry. Count a non-default `sort` in `activeFilterCount` and label it in the panel.
- [ ] **Step 8:** Dish detail ingredient chips render in `post.ingredient_amounts` order, not API/DB order.
- [ ] **Step 9:** Verify: `cd web_ui && npx vitest run && npm run build`; browser check at 1280 and a true 390 viewport (`Emulation.setDeviceMetricsOverride` with `mobile:false` gives a real 390 CSS width; `mobile:true` reports 778 on this host).
- [ ] **Step 10:** Commit `fix(ui): restore the filter overlay and mobile layout`.

## Phase 2: State honesty (Vue + Flutter + server)

**Files:**
- Modify: `server/routes/api/dish_profile.js` (`get_dish_post` returns `viewer_voted` for a signed-in caller)
- Modify: `web_ui/src/views/dish_detail_view.vue`, `flutter_web_dev/lib/screens/dish_detail_screen.dart` (seed vote and cooked state)
- Modify: `web_ui/src/views/cook_view.vue` (Space key handling)
- Modify: `web_ui/src/components/ask_panel.vue` + `web_ui/src/assets/js/ask_format.js` (accept `dish_post_id`, `/cook/:id`)
- Test: `server/test/votes.test.js`, new Vue and Flutter tests

**Fixes:** C1 vote label lies after reload, C8 cooked label repeats, C2 Ask loses the dish context, C4 Space swallows button activation, C5 Escape from body.

- [ ] **Step 1:** Server: when the request carries a valid `token` cookie, `get_dish_post` adds `viewer_voted` and `viewer_cooked` (today's `dish_cooked` row) for that user. Guest stays `null`. Test with a stubbed vote row and a guest request.
- [ ] **Step 2:** Vue detail: seed `voted` and `cooked` from that response; keep the existing optimistic toggles. Flutter detail: same fields.
- [ ] **Step 3:** Cook view: Space toggles the timer only when the event target is not a button, link, input, textarea, select or `[contenteditable]`; `preventDefault` follows the same guard. Verify Next activates with Space.
- [ ] **Step 4:** Ask panel: resolve the dish from `dish_post_id` (fetch the post, use its `dish_id`) and from the `/cook/:dishId` route; pass the id in the request. Verify "What is this dish?" answers about the open dish from the home CTA.
- [ ] **Step 5:** Ask panel Escape: listen on `window` while open so Escape closes even when focus is on body; release the body scroll lock.
- [ ] **Step 6:** Verify: `cd server && npm test`; `cd web_ui && npx vitest run`; `cd flutter_web_dev && flutter test`; browser check of vote and cooked labels across reload in both clients.
- [ ] **Step 7:** Commit `fix(ui): load vote and cooked state and keep the assistant's dish context`.

## Phase 3: Resilience (Vue)

**Files:**
- Create: `web_ui/src/views/not_found_view.vue`
- Modify: `web_ui/src/router/index.js` (catch-all route)
- Modify: `web_ui/src/api/index.js` (401 handling) or the auth store
- Modify: `web_ui/src/views/home_view.vue`, `web_ui/src/views/cuisines_view.vue` (loading vs empty, stats failure note)
- Test: new Vue tests for the catch-all and 401 path

**Fixes:** D1 expired session loops with no sign-in path, D2 unknown routes return 200 and a blank area, B3 rails say "Nothing here yet" while loading, B4 stats vanish silently, D robustness on blocked APIs.

- [ ] **Step 1:** Add a catch-all route rendering a 404 page with the product nav and links to Home and Dishes. `/admin/nope` keeps the admin shell and shows the same message inside it.
- [ ] **Step 2:** Central 401 handling: when an authenticated request returns 401, clear the auth store, keep the current path, redirect to `/signin?next=<path>` with a "session expired" message. Exclude `/api/ai/status` so a guest stays on the page.
- [ ] **Step 3:** Rails and stats: three states — loading (skeleton or a dim "Loading dishes…" line), empty (only after success), error (a short note with Retry). Stats failure shows "Counts unavailable" without hiding the section.
- [ ] **Step 4:** Verify the loop is gone: clear the token cookie, open a protected page, confirm one redirect to sign-in with the message; then restore the token.
- [ ] **Step 5:** Commit `fix(ui): handle expired sessions and unknown routes honestly`.

## Phase 4: Payload and honesty (server + Vue)

**Files:**
- Modify: `server/routes/api/dish_selection.js` (accept `limit`), `server/routes/api/catalog.js` (stats unchanged)
- Modify: `web_ui/src/views/home_view.vue` (rail and popular requests use `limit`)
- Modify: `web_ui/src/views/dishes_view.vue`, `web_ui/src/views/home_view.vue`, `web_ui/src/components/cuisine_rail.vue` (`loading="lazy" decoding="async"` where below the fold, explicit width/height)
- Modify: `web_ui/src/views/home_view.vue` (Most voted filters `points > 0` and breaks ties by name)
- Modify: `web_ui/src/i18n/index.js` (dedupe concurrent catalogue fetches)
- Modify: `server/public/i18n/en.json`/`vi.json` (`home.how2` wording)
- Test: server selection limit test, i18n dedupe test

**Fixes:** D3/B2 oversized photo payload and uncompressed assets, B5 Most voted includes zero-vote rows, B10 379 KB of JSON for 18 cards, A6 duplicate i18n fetch, B8 garbled how-it-works copy.

- [ ] **Step 1:** `GET /api/dish/selection` accepts `limit` (1–100). Home requests six rails with `?cuisine=X&limit=3` and popular with `?sort=votes&limit=3` (implement `sort=votes` as points-descending with a name tie-break). Test both.
- [ ] **Step 2:** Most voted: filter `points > 0`; if fewer than three rows qualify, show what exists and hide the section when none. Copy stays "Most voted".
- [ ] **Step 3:** Image loading: add `loading="lazy" decoding="async"` plus explicit `width`/`height` to every image below the first viewport (rail cards, board list thumbnails) so off-screen photos are not fetched. Measure `/dishes` and `/` transfer before and after with cache disabled.
- [ ] **Step 4:** i18n: keep a shared in-flight promise per language so the catalogue is fetched once.
- [ ] **Step 5:** Reword `home.how2` to "ranked by how many of their ingredients you already have" and its Vietnamese equivalent.
- [ ] **Step 6:** Verify with numbers: `/dishes` initial transfer, `/` initial transfer, first-row time, no console errors; up to three viewport screenshots.
- [ ] **Step 7:** Commit `perf(ui): fetch only what the board renders and defer off-screen photos`.

Note for the human: true thumbnail generation needs an image pipeline (a dependency or a build step). This plan reduces what is fetched and when, but a 900 px JPEG still downloads when a card is first visible. Record that as the remaining gap.

## Cleanup after the fixes

- [ ] Remove the reviewer-created dish `6b122d62c4da405831598e0c` and post `6b122d62c4da405831598e0d`, and the reviewer `dish_cooked` event, then reseed demo activity so the live DB matches the seeded state.
- [ ] Re-run all four reviewers' top reproduction steps to confirm each Important finding is gone.
