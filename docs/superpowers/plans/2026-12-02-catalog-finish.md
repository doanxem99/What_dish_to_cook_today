# Catalog finish: credits, placeholders, script hardening, housekeeping Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the licence credit for every catalog photo in both clients, finish the ten remaining placeholder photos, harden the fetch script, and delete or correct the stale client work the backlog still lists.

**Architecture:** The server already holds every credit in `catalog/images.json`. It attaches a small `image_credit` object to the dish and ingredient detail responses, so Vue and Flutter render the same data without shipping a second copy. The remaining photo work uses the existing `--file` escape on the fetch script. The script hardening is local to that script and its test. Housekeeping removes code that has no inbound reference and corrects the documents that claim features are missing when they exist.

**Tech Stack:** Node 22 Express 5 API, Mongoose 9, Vue 3 + Vite + Vitest, Flutter 3.50 + `flutter test`, `node --test` for the server.

**Spec:** [docs/impl/2026-12-01-catalog-images.md](../impl/2026-12-01-catalog-images.md), [docs/KNOWN_ISSUES.md](../../KNOWN_ISSUES.md), and the surface brief `.impeccable/surfaces/web-ui.md` (Operate mode, market-board world).

## Global Constraints

- Credit copy, exactly: EN `Photo: {author} · {license}`, VI `Ảnh: {author} · {license}`; link label EN `Source`, VI `Nguồn`.
- The credit comes from `catalog/images.json` through the API. Clients never derive it from a file path.
- No credit for a user-uploaded photo: `image_credit` is `null` and no caption renders.
- Attribution is a caption, not a new block: one dim line under the photo, existing type scale, no new dependency, no layout change.
- A phase is one PR. Each phase leaves `main` green on its own.
- Placeholders are still acceptable: an entry with no matching, allowed-licence photo keeps the placeholder and is named in the impl record.
- Destructive deletes in Phase 4 require a grep proving zero inbound references, recorded in the commit message.

## Review Focus

- A dish post whose `name` is not in `catalog/images.json` (user-created dish) must render no caption and must not error.
- A photo replaced under a dish keeps the credit of the old photo unless the fetch script updates both together; the test must catch a path/licence mismatch.
- Vietnamese copy must stay correct with diacritics, and both catalogues must carry every key with the same `{placeholder}` names.
- Flutter's translator uses `{$name}` while Vue uses `{name}`; a shared key with a placeholder currently renders literally in Flutter. The attribution copy exposes it, and the fix must not break existing call sites.
- Deleting the Flutter `pages/` tree must not remove anything the router or another widget imports.

---

## Phase 1: Photo attribution

**Files:**
- Modify: `server/config/catalog/index.js` (cached images + `imageCredit`)
- Modify: `server/routes/api/dish_profile.js:305-314` (`getDishPostDetail`)
- Modify: `server/routes/api/ingredient_profile.js:276-294` (`getIngredientPostDetail`)
- Modify: `server/public/i18n/en.json`, `server/public/i18n/vi.json`
- Modify: `web_ui/src/views/dish_detail_view.vue:241-255`, `web_ui/src/views/ingredient_detail_view.vue:68-69`
- Create: `web_ui/src/assets/js/photo_credit.js`, `web_ui/src/assets/js/photo_credit.test.js`
- Modify: `flutter_web_dev/lib/i18n/i18n.dart:11-19`
- Modify: `flutter_web_dev/lib/api/models.dart` (`DishPost`, ingredient post model)
- Modify: `flutter_web_dev/lib/screens/dish_detail_screen.dart:426-434`, `flutter_web_dev/lib/screens/ingredient_detail_screen.dart:99-104`
- Create: `flutter_web_dev/test/photo_credit_test.dart`
- Test: `server/test/catalog_images.test.js`, `server/test/ingredient_profile.routes.test.js`, `web_ui/src/assets/js/photo_credit.test.js`

**Interfaces:**
- Produces:
  - `imageCredit(kind: 'dish'|'ingredient', name: string): { artist, license, source } | null` from `server/config/catalog/index.js`, backed by one cached read of `images.json`.
  - `creditLine(t: (key, params) => string, credit): string` from `web_ui/src/assets/js/photo_credit.js`, returns `''` for a null credit.
  - API detail responses gain `data.image_credit` with the three fields above, or `null`.
  - Flutter `DishPost.imageCredit` and `IngredientPost.imageCredit` as `Map<String, String>?`.

- [ ] **Step 1: Write the failing server test**

In `server/test/catalog_images.test.js`:

```js
const { imageCredit } = require('../config/catalog')
test('imageCredit returns the credit for a known photo and null otherwise', () => {
    const credit = imageCredit('dish', 'Hue beef noodle soup')
    assert.strictEqual(credit.license, 'CC BY 3.0')
    assert.strictEqual(credit.artist, 'Kham Tran - www.khamtran.com')
    assert.match(credit.source, /^https:\/\/commons\.wikimedia\.org\//)
    assert.strictEqual(imageCredit('dish', 'A user dish with no photo'), null)
    assert.strictEqual(imageCredit('ingredient', 'Dashi stock'), null)
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd server && node --test test/catalog_images.test.js`
Expected: FAIL, `imageCredit is not a function`.

- [ ] **Step 3: Add `imageCredit` to `server/config/catalog/index.js`**

Read `images.json` once into a module-level cache, then return `{ artist, license, source }` for `images[kind === 'ingredient' ? 'ingredients' : 'dishes'][name]`, `null` when absent. Export it beside `loadCatalog`. No other behaviour changes.

- [ ] **Step 4: Attach the credit in both detail helpers, with a route test**

In `getDishPostDetail`, after `data.username` is set: `data.image_credit = imageCredit('dish', data.name)`.
In `getIngredientPostDetail`, convert the document with `.toObject()` first, then set `data.image_credit = imageCredit('ingredient', data.name)`, and return the plain object.
Add to `server/test/ingredient_profile.routes.test.js`: a request for a stubbed post named `Tomato` returns `data.image_credit.license` present, and a post named `A user ingredient` returns `image_credit === null`.

- [ ] **Step 5: Add the two i18n keys to both catalogues and a parity test**

`en.json`: `"dish.photoCredit": "Photo: {author} · {license}"`, `"dish.photoSource": "Source"`.
`vi.json`: `"dish.photoCredit": "Ảnh: {author} · {license}"`, `"dish.photoSource": "Nguồn"`.
Add `server/test/i18n_parity.test.js`: every key in `en.json` exists in `vi.json`, both are non-empty, and the set of `{placeholders}` in each key matches across the two files.
Expected: PASS, and it would fail if a key or a placeholder is dropped.

- [ ] **Step 6: Write the failing Vue formatter test**

`web_ui/src/assets/js/photo_credit.test.js`:

```js
import { expect, test } from 'vitest'
import { creditLine } from './photo_credit'
const t = (key, params) => key === 'dish.photoCredit' ? `Photo: ${params.author} · ${params.license}` : key
test('creditLine joins author and licence, and stays empty without a credit', () => {
    expect(creditLine(t, { artist: 'Khanh', license: 'CC BY 4.0', source: 'https://x' })).toBe('Photo: Khanh · CC BY 4.0')
    expect(creditLine(t, null)).toBe('')
})
```

Run: `cd web_ui && npx vitest run src/assets/js/photo_credit.test.js` → FAIL, module missing.

- [ ] **Step 7: Implement `creditLine` and render the caption in both Vue views**

`creditLine` returns `''` for a falsy credit, otherwise `t('dish.photoCredit', { author, license })`.
Dish detail: under the `img` at `:241-246`, add `<figcaption v-if="post.image_credit" class="text-xs mt-1" style="color: var(--board-dim)">` with the line and an `<a class="link" :href="post.image_credit.source" target="_blank" rel="noopener noreferrer">{{ t('dish.photoSource') }}</a>`. Wrap the image and caption in the existing `<figure>` already used by display blocks (`:276-281`) so the markup matches the page's pattern.
Ingredient detail: same caption under the hero image.

- [ ] **Step 8: Fix the Flutter placeholder syntax and prove it**

`flutter_web_dev/lib/i18n/i18n.dart:11-19`: replace `{$name}` with `{name}` so the shared catalogues interpolate.
`flutter_web_dev/test/photo_credit_test.dart`:

```dart
test('shared catalogue placeholders interpolate', () {
  final i18n = I18n({'dish.photoCredit': 'Photo: {author} · {license}'});
  expect(i18n.t('dish.photoCredit', {'author': 'Khanh', 'license': 'CC BY 4.0'}),
      'Photo: Khanh · CC BY 4.0');
});
```

Run: `cd flutter_web_dev && flutter test test/photo_credit_test.dart` → FAIL before the fix, PASS after.

- [ ] **Step 9: Parse and render the credit in Flutter**

Add `imageCredit` to `DishPost` and the ingredient post model, read from `json['image_credit']`, and render one dim line under `BoardImage` in `dish_detail_screen.dart` and `ingredient_detail_screen.dart`, with the same link target as the web client. Extend `photo_credit_test.dart` with a model test that a missing `image_credit` yields `null`.

- [ ] **Step 10: Verify and commit**

Run: `cd server && npm test`; `cd web_ui && npx vitest run`; `cd flutter_web_dev && flutter test && flutter analyze --no-fatal-infos`.
Expected: server all pass, web all pass, Flutter all pass, analyzer no errors or warnings.

```bash
git add server/config/catalog/index.js server/routes/api server/public/i18n server/test web_ui/src flutter_web_dev
git commit -m "feat(ui): credit the photographer under every catalog photo"
```

---

## Phase 2: The ten remaining placeholders

**Files:**
- Modify: `catalog/dishes.json`, `catalog/ingredients.json`, `catalog/images.json`
- Add: files under `server/public/pictures/dishes/`, `server/public/pictures/ingredients/`
- Modify: `docs/IMAGE_CREDITS.md` (regenerated), `docs/impl/2026-12-01-catalog-images.md`
- Modify: `server/config/catalog/validate.js` (photo floors)

**Interfaces:**
- Consumes: `node scripts/fetch-catalog-images.mjs --only="<name>" --file="File:<name>"` from the previous plan.

Entries, in this order: dishes `Ginger braised chicken`, `Bottle gourd shrimp soup`, `Cabbage and pork soup`, `Sour shrimp soup`, `Steamed fish with ginger`, `Lotus root salad`, `Pork and ginger congee`; ingredients `Dashi stock`, `Japanese short-grain rice`, `Green papaya`.

- [ ] **Step 1: For each entry, list Commons candidates**

Run the workspace helper (recreate it from the previous plan if absent) or query Commons with `filetype:bitmap <term>` and print eight titles with licence and size. Terms to try per entry, in order:
dish names in Vietnamese with diacritics; the English dish name; the key ingredient plus the cooking method (`gà kho`, `canh bầu`, `canh cải chua`, `canh chua tôm`, `cá hấp gừng`, `gỏi ngó sen`, `cháo thịt`); `dashi stock`, `Japanese rice grains`, `green papaya`.
Expected: a short list per entry; skip any result whose licence is not on the allowlist.

- [ ] **Step 2: Fetch only titles that show the dish itself**

For each accepted title: `node scripts/fetch-catalog-images.mjs --only="<entry>" --file="File:<title>"`.
Then open the downloaded file and confirm it shows that dish or ingredient, not a packaging shot, a market stall, or a different dish.
Expected: `OK` line with an allowed licence.

- [ ] **Step 3: Reject and leave the placeholder when nothing fits**

For an entry with no acceptable title after three attempts: run `--file` with nothing, leave the entry without a photo, and add one line to `docs/impl/2026-12-01-catalog-images.md` naming it and the reason. Do not lower the licence rule.

- [ ] **Step 4: Regenerate credits and raise the floors**

Run: `cd server && node scripts/fetch-catalog-images.mjs --doc-only`.
Set `MIN_DISH_IMAGES` and `MIN_INGREDIENT_IMAGES` in `validate.js` to the counts actually reached.
Expected: `node -e "console.log(require('./config/catalog').imageCredit('dish','Gyudon'))"` still prints a credit, and `npm test` passes.

- [ ] **Step 5: Verify and commit**

Run: `cd server && npm test`; `dotnet run --project db_seed_tests`.
Expected: all pass; the seed suite reports the new photo counts.

```bash
git add catalog server/public/pictures docs/IMAGE_CREDITS.md docs/impl server/config/catalog/validate.js
git commit -m "data(catalog): fill the remaining photo placeholders"
```

---

## Phase 3: Fetch script hardening

**Files:**
- Modify: `server/scripts/fetch-catalog-images.mjs`
- Modify: `server/test/catalog_images.test.js`
- Modify: `docs/impl/2026-12-01-catalog-images.md`

**Interfaces:**
- Consumes: nothing new. Produces no interface change; behaviour only.

- [ ] **Step 1: Write the failing provenance test**

In `server/test/catalog_images.test.js`: for every credit that has an `article` field (rows written by the script), assert `new URL(credit.source).hostname` is `commons.wikimedia.org`. Credits without `article` are legacy and exempt, with the exemption named in the test comment.
Run: `cd server && node --test test/catalog_images.test.js`.
Expected: it may already pass; if it passes, prove it can fail by temporarily changing one `source` host in a copy of `images.json` in the test setup, not in the repository file.

- [ ] **Step 2: Make every write atomic**

`writeJson` writes `<name>.tmp` then renames over the target. `download` writes the thumbnail to `<target>.tmp`, renames it, and deletes the previous path when the extension changed. A failed download leaves the old file untouched.
Verify by running `--only="Gyudon" --force` with the network blocked at the fetch step (temporarily rename the file URL) and confirming the existing file is still readable.

- [ ] **Step 3: Reject an unknown `--kind`**

`--kind=dish` (or any value other than `dishes`/`ingredients`) exits 1 with `Unknown --kind "dish"; use dishes or ingredients`, before any request.

- [ ] **Step 4: Correct the impl record**

`docs/impl/2026-12-01-catalog-images.md`: state 134 new files plus 3 replaced, and add `Cabbage and pork soup` to the placeholder list (or the final list after Phase 2).

- [ ] **Step 5: Verify and commit**

Run: `cd server && npm test`.
Expected: all pass.

```bash
git add server/scripts server/test docs/impl
git commit -m "fix(catalog): harden photo fetching against partial writes"
```

---

## Phase 4: Remove dead client code and correct the backlog

**Files:**
- Delete: `web_ui/src/components/comment_section.vue` (after `grep -r comment_section web_ui/src` proves zero imports)
- Delete: `web_ui/src/assets/js/dish_server_action.js::searchDish` only (keep `searchDishSelection`; prove the difference with grep)
- Delete: `flutter_web_dev/lib/pages/dish_detail_page/` (after `grep -r "pages/dish_detail_page" flutter_web_dev/lib` proves zero imports)
- Modify: `docs/KNOWN_ISSUES.md`

- [ ] **Step 1: Prove each candidate is unreferenced**

Run the three greps above and paste each result into the commit message.
Expected: zero inbound references. If any exists, keep that file and note why in the commit message.

- [ ] **Step 2: Delete, then run every suite**

Run: `cd server && npm test`; `cd web_ui && npx vitest run && npm run build`; `cd flutter_web_dev && flutter test && flutter analyze --no-fatal-infos`.
Expected: server all pass, web tests and build pass, Flutter tests pass and the analyzer reports no errors or warnings. A build failure means a deleted file was reachable after all: restore it and stop.

- [ ] **Step 3: Correct `docs/KNOWN_ISSUES.md` items 1-4**

Replace each with what the code now does, naming the file and line that proves it: Flutter renders `display_blocks` on the live screen (`dish_detail_screen.dart:478`); comments are live (`dish_detail_view.vue:288-320`); votes are live (`dish_detail_view.vue:208`); the navbar search submits to `/dishes?q=` and `dishes_view.vue:98` runs it. Keep the licences item from the previous plan.
Expected: no item in that file describes a feature that exists.

- [ ] **Step 4: Commit**

```bash
git add -A web_ui/src flutter_web_dev/lib docs/KNOWN_ISSUES.md
git commit -m "chore(client): drop unreferenced stubs and correct the backlog"
```

---

## Final verification (after all four phases)

- [ ] `cd server && npm test` → all pass
- [ ] `cd web_ui && npx vitest run && npm run build` → all pass
- [ ] `cd flutter_web_dev && flutter test && flutter analyze --no-fatal-infos` → all pass, no errors or warnings
- [ ] `dotnet run --project db_seed_tests` → `ALL CHECKS PASSED`
- [ ] docker compose rebuild, admin reset, demo activity seed, then open a dish page and an ingredient page in Vue and Flutter: the caption under the photo shows author, licence and a working source link, in both languages
- [ ] `docs/KNOWN_ISSUES.md` has no stale item and `docs/IMAGE_CREDITS.md` matches `catalog/images.json`

## Self-review

- Coverage: attribution (Phase 1), placeholders (Phase 2), script minors (Phase 3), dead code and stale docs (Phase 4). The five items the user listed map: 1→Phase 1, 2→Phase 2, 3 and 4→Phase 3, 5→Phase 4.
- Rulings recorded up front: votes, comments, navbar search and Flutter display blocks already ship, so item 5 is cleanup and doc correction, not new features. Evidence is in `dish_detail_view.vue:208,288`, `navbar.vue:27`, `dishes_view.vue:98`, `dish_detail_screen.dart:478`.
- New finding folded in: Flutter's `t()` looks for `{$name}` while the shared catalogues use `{name}`, so every parameterised key renders literally in Flutter. Phase 1 Step 8 fixes it with a test.
- Type consistency: `imageCredit`, `creditLine`, `image_credit`, `imageCredit` field names are used identically across server, Vue and Flutter tasks.
- Proportion: four phases, one small helper per client, one data pass, one deletion pass; no new dependency and no new screen.
