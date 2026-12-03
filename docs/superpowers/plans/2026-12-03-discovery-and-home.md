# Discovery and home: filters, cards, home content, cuisines, cookbook Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the catalog easy to narrow down, give every dish card the same height, turn the home page into a finished front door, and add browse-by-cuisine and a personal cookbook in both clients.

**Architecture:** Cuisine and cook time are catalog facts, not database columns. They live on `catalog/dishes.json`, are cached once per server process, and join onto the existing dish selection rows by dish name. That keeps the reset, the C# seeder and the schema untouched. Filters are server query parameters on the existing selection endpoint, so a filtered board is not capped by the current 24-row limit. The cookbook reuses `user_event`, which already stores cooked and viewed rows, and adds one event type for saves.

**Tech Stack:** Express 5 API, Mongoose 9, Vue 3 + Tailwind 4 + Pinia, Flutter 3.50, shared i18n JSON in `server/public/i18n/`, `node --test`, Vitest, `flutter test`.

**Spec:** PRODUCT.md, `.impeccable/surfaces/web-ui.md` (Operate mode, market board), and this conversation's answers: all filter facets, fixed card height, editorial home, cuisines + cookbook, both clients.

## Global Constraints

- Cuisine values, exactly: `vietnamese`, `chinese`, `thai`, `korean`, `japanese`. Display EN: Vietnamese, Chinese, Thai, Korean, Japanese. Display VI: Việt, Trung Quốc, Thái Lan, Hàn Quốc, Nhật Bản.
- `cook_time_minutes` is a whole number of minutes, a home-cook estimate, never presented as a measured fact. Document that in `docs/catalog-sources.md` once.
- Time buckets, exactly: `under30` = 1–30, `30to60` = 31–60, `over60` = 61+.
- Grid card height, exactly: 300 px at `lg` breakpoint, 320 px below it, image fixed at 144 px, dish name clamped to one line, description clamped to two lines. Same numbers in Flutter (logical pixels).
- The Dishes page ingredient input loses its `max-width: 320px` and fills its container.
- Every new user-facing string gets both `en.json` and `vi.json` entries with identical `{placeholders}`.
- Filter state is shareable: it lives in the URL query (`?cuisine=thai&max_time=30&cookable=1&missing=2&photo=1&sort=quickest`).
- No new dependency in either client. No new database collection.
- Each phase is one PR and leaves `main` green.

## Review Focus

- A dish whose catalog row lacks cuisine or time (a user-created dish) must not disappear from the board, and must not crash the join.
- Filters combined must not produce a silently empty board: the empty state names what is filtered and offers one clear reset.
- Fixed card height must survive a long Vietnamese name, a missing photo, and a two-line description without clipping the name or hiding the match counter.
- The cookbook is per user and private: no endpoint may return another user's saves or cooked rows.
- Flutter and Vue must show the same filtered result for the same URL; a mismatch means the server contract drifted.

---

## Phase 1: Catalog metadata and its API

**Files:**
- Modify: `catalog/dishes.json` (add `cuisine` and `cook_time_minutes` to all 90 rows)
- Modify: `server/config/catalog/index.js` (cached metadata map)
- Modify: `server/routes/api/dish_selection.js` (`toPreviews` joins metadata, new filter params)
- Modify: `server/routes/api/dish_search.js` (rows carry cuisine and time)
- Modify: `docs/catalog-sources.md` (one paragraph: these two fields are our own estimates)
- Test: `server/test/dish_selection_filters.test.js` (new), `server/test/catalog.test.js`

**Interfaces:**
- Produces:
  - `dishMeta(name: string): { cuisine, cook_time_minutes } | null` from `server/config/catalog/index.js`, backed by one cached read of `dishes.json`.
  - `GET /api/dish/selection` and `GET /api/dish/selection/ingredients/:ids` accept `cuisine`, `max_time`, `cookable`, `missing`, `photo`, `sort` and all combine with AND.
  - Selection rows gain `cuisine` and `cook_time_minutes` (both `null` when unknown).
  - `sort` values: `name`, `quickest`, `match` (default `match`).

- [ ] **Step 1: Write the failing catalog test**

In `server/test/catalog.test.js`:

```js
test('every catalog dish names a cuisine and a cook time', () => {
    const catalog = loadCatalog()
    const allowed = ['vietnamese', 'chinese', 'thai', 'korean', 'japanese']
    for (const dish of catalog.dishes) {
        assert.ok(allowed.includes(dish.cuisine), `${dish.name} has cuisine "${dish.cuisine}"`)
        assert.ok(Number.isInteger(dish.cook_time_minutes) && dish.cook_time_minutes > 0, `${dish.name} has no cook time`)
    }
    assert.strictEqual(catalog.dishes.filter(d => d.cuisine === 'vietnamese').length >= 50, true)
})
```

Run: `cd server && node --test test/catalog.test.js` → FAIL on the first dish without `cuisine`.

- [ ] **Step 2: Add the two fields to all 90 catalog rows**

Cuisine by set: the 50 Vietnamese dishes (the existing 13 plus the 37 added in the expansion) are `vietnamese`; then 10 each `chinese`, `thai`, `korean`, `japanese`. Use the dish's own steps and ingredients to estimate time: soups and braises 60–180, stir-fries and salads 20–35, grilled and fried 30–50, rice and noodle bowls 25–45, desserts 30–60. Round to a multiple of 5. Every row gets a number; no row is left null.

- [ ] **Step 3: Run the catalog test again**

Run: `cd server && node --test test/catalog.test.js`
Expected: PASS, and `validateCatalog(loadCatalog())` still returns `[]`.

- [ ] **Step 4: Write the failing filter tests**

New `server/test/dish_selection_filters.test.js`, stub `config/database/connection` in the style of `server/test/votes.test.js` with three best posts named after real catalog dishes of different cuisines, then assert through the router:

```js
test('cuisine and max_time narrow the board and stay combined', async () => { /* ?cuisine=thai&max_time=30 → only the Thai dish at or under 30 */ })
test('cookable returns only rows with no missing ingredient', async () => { /* pantry covers one dish fully */ })
test('missing caps the number of absent ingredients', async () => { /* ?missing=1 */ })
test('photo and sort=quickest order and filter as named', async () => { /* photo=1 drops rows without profile_image; quickest sorts ascending */ })
test('a dish with no catalog metadata stays in an unfiltered board', async () => { /* unknown name → kept, cuisine null */ })
```

Run: `cd server && node --test test/dish_selection_filters.test.js` → FAIL, the params are ignored today.

- [ ] **Step 5: Implement the join and the filters**

In `server/config/catalog/index.js` add `dishMeta` with a module-level cache, beside `imageCredit`. In `dish_selection.js`, extend `toPreviews` to attach `cuisine` and `cook_time_minutes` from `dishMeta(row.name)`, and apply filters after the rows are built: `cuisine`, `max_time` (`cook_time_minutes <= max_time`), `cookable` (`missing_ids.length === 0`), `missing` (`missing_ids.length <= missing`), `photo` (`profile_image` non-empty), then `sort`. Unknown cuisine or a non-numeric time is a 400 with `{isSuccess:false, detail}`.

- [ ] **Step 6: Carry the fields through keyword search**

`server/routes/api/dish_search.js` rows gain `cuisine` and `cook_time_minutes` from `dishMeta`, so the search path on the Dishes page can filter the same way.

- [ ] **Step 7: Verify and commit**

Run: `cd server && npm test`.
Expected: all pass.

```bash
git add catalog/dishes.json server/config/catalog/index.js server/routes/api server/test docs/catalog-sources.md
git commit -m "feat(catalog): add cuisine and cook-time metadata with board filters"
```

---

## Phase 2: Dishes page filters, both clients

**Files:**
- Modify: `web_ui/src/views/dishes_view.vue`
- Create: `web_ui/src/components/dish_filter_panel.vue`
- Create: `web_ui/src/assets/js/dish_filter_state.js` (+ `.test.js`)
- Modify: `flutter_web_dev/lib/screens/dishes_screen.dart`
- Create: `flutter_web_dev/lib/widgets/dish_filter_sheet.dart`
- Modify: `server/public/i18n/en.json`, `vi.json`
- Test: `web_ui/src/assets/js/dish_filter_state.test.js` (new), Vue component behaviour test

**Interfaces:**
- Consumes: the query parameters from Phase 1.
- Produces:
  - `parseFilters(query): Filters` and `toQuery(filters): object` in `dish_filter_state.js`, with `Filters = { cuisine, maxTime, cookable, missing, photo, sort }`.
  - `Filter button` with a count badge; opening it shows cuisine chips, a time select (`Any`, `Under 30 min`, `30–60 min`, `Over 60 min`), toggles for "I can cook it now" and "Has a photo", a missing-ingredients select (`Any`, `0`, `1`, `2+`), and a sort select (`Best match`, `Name`, `Quickest`). Apply and Reset.

- [ ] **Step 1: Write the failing state test**

```js
test('filters round-trip through the URL query', () => {
    const filters = parseFilters({ cuisine: 'thai', max_time: '30', cookable: '1', missing: '1', photo: '1', sort: 'quickest' })
    assert.deepStrictEqual(filters, { cuisine: 'thai', maxTime: 30, cookable: true, missing: 1, photo: true, sort: 'quickest' })
    assert.deepStrictEqual(toQuery(filters), { cuisine: 'thai', max_time: '30', cookable: '1', missing: '1', photo: '1', sort: 'quickest' })
})
test('empty filters produce an empty query', () => { /* {} for defaults */ })
```

Run: `cd web_ui && npx vitest run src/assets/js/dish_filter_state.test.js` → FAIL, module missing.

- [ ] **Step 2: Implement the state helper and the filter panel**

Panel is a `<details>`-based disclosure or a dialog on small screens; it holds no state of its own beyond a draft copy, and emits `apply`/`reset`. Wording comes from the new i18n keys.

- [ ] **Step 3: Wire the Dishes page**

Read filters from `$route.query`, pass them to the selection request, keep the URL in sync on apply, show the active filter count on the button, and when the result is empty because of filters show `t('dishes.noFilterMatches')` plus a Reset button.

- [ ] **Step 4: Add the same controls in Flutter**

`DishFilterSheet` is a modal bottom sheet opened from a filter icon beside the view switch; it holds the same six fields and calls the same endpoint with the same query names. State lives in `DishesScreen` and is passed to the API call.

- [ ] **Step 5: Verify**

Run: `cd web_ui && npx vitest run`; `cd flutter_web_dev && flutter test`.
Expected: all pass; manually confirm a Thai + under-30 filter returns the same dishes in both clients.

```bash
git add web_ui/src flutter_web_dev/lib server/public/i18n
git commit -m "feat(ui): filter the dish board by cuisine, time, missing and sort"
```

---

## Phase 3: Card height, search width, and text clamping

**Files:**
- Modify: `web_ui/src/views/dishes_view.vue` (grid card, ingredient input)
- Modify: `flutter_web_dev/lib/screens/dishes_screen.dart` (`_gridCard`, board picker field)
- Modify: `web_ui/src/assets/css/*.css` only if a shared clamp utility is needed

**Interfaces:**
- Produces: fixed card height and clamped text per Global Constraints; input fills its container.

- [ ] **Step 1: Fix the search width in Vue**

Remove `style="max-width: 320px"` from `#board-add` (`dishes_view.vue:171`), keep `class="input"`, and let it fill the column. On Flutter the `TextField` already stretches; confirm inside its `Row`/`Column` and fix if constrained.

- [ ] **Step 2: Fix the card height in Vue**

Grid card root gets `h-[320px] lg:h-[300px]`, the image keeps `h-36` (144 px), name uses `truncate`, description uses a two-line clamp, and the body is `flex-1 min-h-0` so the match counter stays pinned bottom-right. Test at 360 px, 768 px and 1280 px wide with the longest Vietnamese name in the catalog (`Bánh canh cua` versus the longest actual string — measure, do not guess).

- [ ] **Step 3: Mirror in Flutter**

`_gridCard` gets `SizedBox(height: 300)` with the same internal split, `maxLines: 1` for the name and `maxLines: 2` with `TextOverflow.ellipsis` for the description. Confirm no overflow stripe on a 320 px-wide window.

- [ ] **Step 4: Verify**

Run: `cd web_ui && npm run build && npx vitest run`; `cd flutter_web_dev && flutter test && flutter analyze --no-fatal-infos`.
Expected: builds clean, tests pass, no analyzer errors. Screenshot both clients at 1280 px and compare card heights.

```bash
git add web_ui/src flutter_web_dev/lib
git commit -m "fix(ui): equalise dish cards and let the picker field fill its column"
```

---

## Phase 4: Editorial home page

**Files:**
- Modify: `server/routes/api/dish_selection.js` or a new `server/routes/api/catalog.js` (public stats)
- Modify: `web_ui/src/views/home_view.vue`, `web_ui/src/components/for_you_strip.vue` (only if a wrapper is needed)
- Create: `web_ui/src/components/cuisine_rail.vue`
- Modify: `flutter_web_dev/lib/screens/home_screen.dart`
- Modify: i18n catalogues
- Test: `server/test/catalog_stats.test.js`, Vue snapshot-free behaviour test

**Interfaces:**
- Produces: `GET /api/catalog/stats` → `{ dishes, ingredients, cuisines: [{ cuisine, count }] }`, public, counts only, no admin data.
- Consumes: `GET /api/dish/selection/` for cuisine rails and popular rows.

- [ ] **Step 1: Write the failing stats test**

```js
test('public stats report catalog counts without admin data', async () => { /* status 200, dishes 90, ingredients 101, five cuisines, no users/jobs keys */ })
```

Run: `node --test test/catalog_stats.test.js` → FAIL, route missing.

- [ ] **Step 2: Implement the stats route** mounted at `/api/catalog`, reading the cached catalog and counting cuisines.

- [ ] **Step 3: Build the home sections, in this order**

1. Hero: the existing title and subtitle, with the picker panel as the primary action (keep the current left-column picker; do not duplicate it).
2. "For you tonight" strip when signed in (exists; keep).
3. Cuisine rails: five rows, each with the cuisine name, dish count, three dish cards and a "See all" link to `/dishes?cuisine=<value>`.
4. Catalog stats strip: 90 dishes, 101 ingredients, five cuisines, pulled from the stats route.
5. Popular this week: top 3 best posts by points, explicitly labelled by votes so nothing is invented.
6. How selection works (exists).
7. Closing line linking to `/dishes` and, when signed in, `/cookbook`.

- [ ] **Step 4: Mirror the sections in Flutter** using the existing `BoardCard`/`BoardChip` widgets and a horizontal `ListView` for rails.

- [ ] **Step 5: Verify** with the full suites and a screenshot of `/` at 1280 px and 390 px.

```bash
git add server/routes server/test server/public/i18n web_ui/src flutter_web_dev/lib
git commit -m "feat(ui): turn the home page into an editorial catalog front door"
```

---

## Phase 5: Cuisines page and cookbook, both clients

**Files:**
- Create: `web_ui/src/views/cuisines_view.vue`, `web_ui/src/views/cookbook_view.vue`
- Modify: `web_ui/src/router/index.js`, `web_ui/src/components/navbar.vue` (Cuisines link; Cookbook under the account menu)
- Create: `flutter_web_dev/lib/screens/cuisines_screen.dart`, `flutter_web_dev/lib/screens/cookbook_screen.dart`
- Modify: `flutter_web_dev/lib/app.dart`, `flutter_web_dev/lib/widgets/app_shell.dart` (nav entries)
- Modify: `server/config/ai/events.js` (add `dish_saved`), `server/routes/api/ai.js` (accept it), `server/routes/api/dish_suggestions.js` if weights need it
- Modify: `web_ui/src/views/dish_detail_view.vue`, `flutter_web_dev/lib/screens/dish_detail_screen.dart` (Save button)
- Test: `server/test/events_saved.test.js` (new), Vue and Flutter tests

**Interfaces:**
- Produces:
  - `POST /api/ai/events` accepts `type: 'dish_saved'` and toggles: a second call for the same dish on the same day removes the row, response `{ saved: boolean }`. Other event types keep their current insert-only behaviour.
  - `GET /api/ai/events?type=dish_saved` returns only the caller's saved rows. Cooked stays `type=dish_cooked`.
  - `/cuisines` lists the five cuisines with counts and three sample dishes each.
  - `/cookbook` requires sign-in, and shows two sections: Saved and Cooked (last 90 days, from events).

- [ ] **Step 1: Write the failing saved-event test** — toggle adds then removes, another user's rows are invisible, an unknown type is rejected.

- [ ] **Step 2: Implement the toggle** in `events.js` next to `recordUserEvent`, keeping the daily upsert and TTL rules; wire the route.

- [ ] **Step 3: Build the Save button** on both dish detail screens, next to Vote, with `t('dish.save')`/`t('dish.saved')`.

- [ ] **Step 4: Build `/cuisines`** with the five cards, counts from the stats route, and sample dishes from the selection endpoint filtered by cuisine.

- [ ] **Step 5: Build `/cookbook`** with Saved and Cooked, empty states that explain how a dish gets there, and links to each dish.

- [ ] **Step 6: Add navigation** in both clients, then verify both suites plus a signed-in walk: save a dish, see it in the cookbook, unsave it, see it leave.

```bash
git add server web_ui/src flutter_web_dev/lib server/public/i18n
git commit -m "feat(ui): add cuisine browsing and a personal cookbook"
```

---

## Final verification

- [ ] `cd server && npm test`; `cd web_ui && npx vitest run && npm run build`; `cd flutter_web_dev && flutter test && flutter analyze --no-fatal-infos`; `dotnet run --project db_seed_tests`
- [ ] Rebuild the stack, reset, seed demo activity, then walk: Dishes filters in both clients with the same URL, card heights equal at 1280 px, home rails and stats, cuisines page, save and cookbook
- [ ] Both languages checked on every new string

## Self-review

- Coverage: metadata + API (Phase 1), filters in both clients (Phase 2), card height and search width (Phase 3), editorial home (Phase 4), cuisines and cookbook (Phase 5). The five requirements map: filters → 2, card height → 3, home content → 4, useful pages → 5, search width → 3.
- Rulings recorded in the plan: cuisine and time live in the catalog, not the database, because no field exists and the reset/seeder would otherwise need a schema change in two languages; cook time is an estimate and documented as one; the cookbook uses the existing event store plus one new event type rather than a new collection.
- Risk called out: the board currently caps at 24 rows, so filters must run server-side or a filtered result can silently truncate. Phase 1 makes them server parameters for exactly that reason.
- Proportion: five phases; no new dependency, no new collection, one new event type, four new screens across two clients.
