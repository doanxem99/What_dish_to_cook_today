# Catalog images implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every dish and ingredient a correct, clearly licensed photo, or the existing placeholder, with provenance recorded in the repository.

**Architecture:** One idempotent fetch script resolves each missing entry through a Wikipedia article lead image, confirms the file lives on Wikimedia Commons, checks the licence against a commercial-use allowlist, downloads a 900 px thumbnail into `server/public/pictures/`, then writes the credit into `catalog/images.json`, the path into the entry's `image` field, and regenerates `docs/IMAGE_CREDITS.md`. Pure helpers live in `server/config/catalog/images.js` so they can be unit tested without network. Existing rows are never rewritten; the only exceptions are the 14 non-commercial ingredient photos and one orphan credit, which this plan replaces or removes.

**Tech Stack:** Node 22 ESM script, `node --test` (CJS) tests, Wikimedia/Commons MediaWiki API, existing catalog JSON, existing C#/JS reset path (no change).

**Spec:** `docs/superpowers/plans/2026-11-30-catalog-expansion.md` (catalog decisions) plus this conversation's answers: missing dishes **and** missing ingredients, 900 px wide, placeholder when nothing suitable exists.

## Global Constraints

- Licence allowlist: `CC0`, public domain, `CC BY` and `CC BY-SA` of any version only. Any licence containing `nc` or `nd`, `fair use`, `non-free`, or `unknown` is rejected. Exact rule is the `isAllowedLicence` helper in Task 1.
- Every file must come from a page on `commons.wikimedia.org`; a file that only exists on a local wiki (fair use) is rejected.
- Each stored photo is a thumbnail **900 px wide**, JPEG unless the source is PNG, which stays PNG.
- `image` on a catalog row is `""` or a path that exists under `server/`. Never a URL.
- Existing photo files and their credit rows stay byte-identical unless the licence is NC/ND (14 rows, Task 4).
- No new runtime dependency. No new UI. No image processing library.
- One commit for code and tests, one commit per data group (dishes, ingredients).

## Review Focus

- A Wikipedia search hit that is not the dish (a restaurant, a festival, a disambiguation page) would put a wrong photo on a dish page. Mitigation: the credit records `article`, and each downloaded image is visually checked before commit.
- A fair-use image on a local wiki looks identical in the API response to a Commons one. Mitigation: the Commons API must return the file, otherwise it is skipped.
- CC BY / CC BY-SA require attribution to be shown where the work is used. The repo has credits but no visible credit line in the UI. Task 6 records this in `docs/KNOWN_ISSUES.md` rather than adding UI.
- A rerun must not duplicate or re-download work. Mitigation: skip entries that already have a file and a credit row; `--force` is the only way to replace one.
- The catalog test suite must fail when a photo file exists but its credit row does not, so attribution cannot silently drift. Task 1 adds that test.

---

### Task 1: Image credit helpers and their tests

**Files:**
- Create: `server/config/catalog/images.js`
- Create: `server/test/catalog_images.test.js`

**Interfaces:**
- Produces:
  - `slugify(text: string): string` — folds Vietnamese diacritics to ASCII, lowercases, non-alphanumerics to `-`, trims `-`.
  - `isAllowedLicence(licence: string): boolean`
  - `normaliseLicence(value: string): string` — `'by-sa 2.0'` to `'CC BY-SA 2.0'`, `'cc0 1.0'` to `'CC0'`, trims.
  - `creditRow({ slug, term, file, source, licence, artist, article }): object` — returns exactly the five existing keys plus `article`; throws when a required value is empty.

- [ ] **Step 1: Write the failing test**

```js
// server/test/catalog_images.test.js
const test = require('node:test')
const assert = require('node:assert')
const { slugify, isAllowedLicence, normaliseLicence, creditRow } = require('../config/catalog/images')

test('slugify folds Vietnamese diacritics', () => {
    assert.strictEqual(slugify('Bún bò Huế'), 'bun-bo-hue')
    assert.strictEqual(slugify('Đậu hũ sốt cà'), 'dau-hu-sot-ca')
    assert.strictEqual(slugify('Gỏi ngó sen'), 'goi-ngo-sen')
})

test('licence allowlist rejects non-commercial and no-derivative', () => {
    assert.strictEqual(isAllowedLicence('CC BY-SA 4.0'), true)
    assert.strictEqual(isAllowedLicence('CC0 1.0'), true)
    assert.strictEqual(isAllowedLicence('Public domain'), true)
    assert.strictEqual(isAllowedLicence('by 2.0'), true)
    assert.strictEqual(isAllowedLicence('by-nc 2.0'), false)
    assert.strictEqual(isAllowedLicence('by-nc-nd 2.0'), false)
    assert.strictEqual(isAllowedLicence('by-nc-sa 2.0'), false)
    assert.strictEqual(isAllowedLicence('Fair use'), false)
    assert.strictEqual(isAllowedLicence('unknown'), false)
})

test('normaliseLicence produces one readable form', () => {
    assert.strictEqual(normaliseLicence('by-sa 2.0'), 'CC BY-SA 2.0')
    assert.strictEqual(normaliseLicence('cc0 1.0'), 'CC0')
    assert.strictEqual(normaliseLicence('CC BY-SA 4.0'), 'CC BY-SA 4.0')
})

test('creditRow refuses an empty artist or source', () => {
    const ok = creditRow({
        slug: 'bun-bo-hue', term: 'bún bò huế', file: 'public/pictures/dishes/bun-bo-hue.jpg',
        source: 'https://commons.wikimedia.org/wiki/File:Bun_bo_hue.jpg',
        licence: 'CC BY-SA 4.0', artist: 'A Cook', article: 'https://vi.wikipedia.org/wiki/Bún_bò_Huế'
    })
    assert.strictEqual(ok.license, 'CC BY-SA 4.0')
    assert.throws(() => creditRow({ ...ok, source: '', file: ok.file, artist: 'x', term: 't', slug: 's', article: 'a', licence: ok.license }))
})

test('every stored image has a credit row with the same file', () => {
    const fs = require('node:fs')
    const path = require('node:path')
    const { loadCatalog } = require('../config/catalog')
    const catalog = loadCatalog()
    for (const [kind, rows, credits] of [
        ['dish', catalog.dishes, catalog.images.dishes],
        ['ingredient', catalog.ingredients, catalog.images.ingredients]
    ]) {
        for (const row of rows.filter(item => item.image)) {
            const credit = credits[row.name]
            assert.ok(credit, `${kind} "${row.name}" has a photo but no credit row`)
            assert.strictEqual(credit.file, row.image, `${kind} "${row.name}" credit points at another file`)
            assert.strictEqual(isAllowedLicence(credit.license), true, `${kind} "${row.name}" uses ${credit.license}`)
            assert.match(credit.source, /^https:\/\//)
            assert.ok(credit.artist && credit.artist !== 'unknown', `${kind} "${row.name}" has no author`)
        }
    }
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && node --test test/catalog_images.test.js`
Expected: FAIL, `Cannot find module '../config/catalog/images'`.

- [ ] **Step 3: Implement `server/config/catalog/images.js`**

`slugify` uses `String.prototype.normalize('NFD')`, strips `\u0300-\u036f`, maps `đ/Đ` to `d/D`, then `replace(/[^a-z0-9]+/gi, '-')`. `isAllowedLicence` lowercases, returns false on `/nc|nd|fair use|non-free|unknown|all rights/`, true on `/^(cc0|public domain|pd|by(-sa)?( \d+(\.\d+)?)?|cc by(-sa)?( \d+(\.\d+)?)?)/`. `normaliseLicence` maps bare `by`/`by-sa`/`by-nc` style strings to `CC ...` and `cc0` to `CC0`. `creditRow` returns `{ slug, term, file, source, license: normaliseLicence(licence), artist, article }` and throws `Error('image credit needs ' + field)` for any empty `file`, `source`, `artist`, `article`.

- [ ] **Step 4: Run tests, expecting the data test to fail on the two known defects**

Run: `cd server && node --test test/catalog_images.test.js`
Expected: helper tests PASS; `every stored image has a credit row` PASS; nothing else runs yet. (The NC/ND rows are only checked once the allowlist test above reads them — this test asserts allowed licences, so it is expected to FAIL on the 14 existing NC/ND ingredient photos and on `Orange`.) Fixing them is Task 4, so leave them failing here and confirm the failure names match:
`ingredient "Tomato" uses by-nc 2.0` … `ingredient "Rice" uses by-nc-nd 2.0`.

- [ ] **Step 5: Commit**

```bash
git add server/config/catalog/images.js server/test/catalog_images.test.js
git commit -m "feat(catalog): add image credit helpers and allowlist test"
```

---

### Task 2: The fetch script

**Files:**
- Create: `server/scripts/fetch-catalog-images.mjs`
- Modify: `docs/IMAGE_CREDITS.md` (generated)
- Modify: `catalog/images.json`, `catalog/dishes.json`, `catalog/ingredients.json` (written by the script)

**Interfaces:**
- Consumes: `slugify`, `isAllowedLicence`, `normaliseLicence`, `creditRow` from `server/config/catalog/images.js`.
- Produces: a script run as `node scripts/fetch-catalog-images.mjs [--kind=dishes|ingredients] [--only=<name>] [--force]`.
  Exit 0 when every requested entry ended with a photo or a recorded reason; exit 1 only on an unexpected error.
  Prints one line per entry: `OK <name> <licence> <article>`, `SKIP <name> already credited`, `MISS <name> no article`, `REJECT <name> <reason>`.

Resolution order per entry, stopping at the first accepted file:
1. Vietnamese Wikipedia search with `name_vi`.
2. English Wikipedia search with `name`.
3. Commons category search with `name` (`generator=categorymembers` is not needed; a `filetype:bitmap` search on the name is enough).

For each search hit: read `prop=pageimages&piprop=name|thumbnail&pithumbsize=900`, take the page-image file name, then ask `https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=900&titles=File:<name>`. Missing on Commons → reject. Then check `extmetadata.LicenseShortName` with `isAllowedLicence`, mime `image/(jpeg|png|webp)`, and that the thumbnail URL returns 200 with an image content type.

- [ ] **Step 1: Write the script** with a 700 ms delay between API calls, `User-Agent: WhatDishToCookToday/1.0 (catalog images)`, and a dry-run flag `--dry-run` that prints decisions without writing.
- [ ] **Step 2: Run it on one dish and inspect the output**

Run: `cd server && node scripts/fetch-catalog-images.mjs --kind=dishes --only="Bún bò Huế"`
Expected: `OK Hue beef noodle soup CC BY-SA ... https://vi.wikipedia.org/wiki/Bún_bò_Huế`, a new file under `server/public/pictures/dishes/`, a new key in `catalog/images.json`, and `"image"` set on that dish in `catalog/dishes.json`.

- [ ] **Step 3: Verify the credit row and the file**

Run: `cd server && node -e "const i=require('../catalog/images.json');console.log(i.dishes['Hue beef noodle soup'])"`
Expected: `{ slug, term, file, source, license, artist, article }`, `license` on the allowlist, `source` a `commons.wikimedia.org` file page.

- [ ] **Step 4: Open the downloaded image and confirm it shows the dish**

Use the `read` tool on `server/public/pictures/dishes/<slug>.jpg`.
Expected: a bowl of bún bò Huế. If not, delete the file, remove the `image` value and credit row, and rerun with the next search term. Record the rejected term inside the credit row's `term` only when accepted.

- [ ] **Step 5: Commit the script and the single sample**

```bash
git add server/scripts/fetch-catalog-images.mjs catalog/images.json catalog/dishes.json server/public/pictures/dishes
git commit -m "feat(catalog): fetch dish and ingredient photos from Commons"
```

---

### Task 3: Dishes

**Files:**
- Modify: `catalog/dishes.json`, `catalog/images.json`, `docs/IMAGE_CREDITS.md`
- Add: 78 files under `server/public/pictures/dishes/`
- Modify: `server/config/catalog/validate.js` (image floors)

**Interfaces:**
- Consumes: the script from Task 2 unchanged.

- [ ] **Step 1: Run the remaining 77 dishes**

Run: `cd server && node scripts/fetch-catalog-images.mjs --kind=dishes`
Expected: 78 `OK` lines or a mix with `MISS`/`REJECT`; about 8 minutes; no crash. Entries that end without a photo keep `image: ""`.

- [ ] **Step 2: Visually check every new dish photo**

Read each new file in batches of 10. Reject any photo that is not the named dish (wrong dish, restaurant interior, map, logo, a raw ingredient).
For each reject: delete the file, clear the `image` value, delete the credit row, rerun with `--only="<name>" --force`.
Expected: a short reject list of at most 10 entries, all fixed by the rerun or left as placeholder.

- [ ] **Step 3: Update image floors in `validate.js`**

Add `MIN_DISH_IMAGES` and `MIN_INGREDIENT_IMAGES` constants next to `MIN_DISHES`; set them to the counts achieved in this task and Task 4. Push a problem when the number of rows with a non-empty `image` drops below the floor.

- [ ] **Step 4: Run the server tests**

Run: `cd server && npm test`
Expected: all pass except the Task 1 allowlist test on the 14 NC/ND ingredient rows. If anything else fails, fix it before committing.

- [ ] **Step 5: Commit**

```bash
git add server/public/pictures/dishes catalog/dishes.json catalog/images.json docs/IMAGE_CREDITS.md
git commit -m "data(catalog): add photos for the remaining dishes"
```

---

### Task 4: Ingredients, plus the non-commercial cleanup

**Files:**
- Modify: `catalog/ingredients.json`, `catalog/images.json`, `docs/IMAGE_CREDITS.md`
- Add: up to 69 files under `server/public/pictures/ingredients/`
- Delete: the 14 NC/ND files replaced by new ones, and the orphan `Orange` credit

**Interfaces:**
- Consumes: the script from Task 2; `--force` replaces an existing entry.

- [ ] **Step 1: Run the 69 missing ingredients**

Run: `cd server && node scripts/fetch-catalog-images.mjs --kind=ingredients`
Expected: `OK` lines with a Commons source for each; `MISS` for anything without a usable article (that entry keeps the placeholder).

- [ ] **Step 2: Replace the 14 non-commercial photos**

Run the script again with `--kind=ingredients --force` for exactly these names: Tomato, Onion, Lemongrass, Scallion, Thai basil, Mung bean, Tamarind, Cooking oil, Star anise, Fish, Soy sauce, Shrimp, Egg, Rice.
Expected: each ends `OK` with `CC BY`, `CC BY-SA`, `CC0` or `Public domain`. If an entry cannot be replaced with an allowed licence, delete its file and set `image: ""` so the placeholder shows rather than shipping a non-commercial photo.

- [ ] **Step 3: Remove the orphan `Orange` credit**

Delete the `Orange` key from `catalog/images.json` and the file `server/public/pictures/ingredients/Orange.jpg` if it exists.
Expected: `node -e "console.log(require('../catalog/images.json').ingredients.Orange)"` prints `undefined`.

- [ ] **Step 4: Visually check every new and replaced ingredient photo**

Read each file in batches of 10; reject wrong subjects (a cooked dish instead of the raw ingredient, a logo, a packet with unreadable branding where the food is not visible).
Expected: reject list fixed by rerun or left as placeholder.

- [ ] **Step 5: Run the tests that were failing**

Run: `cd server && node --test test/catalog_images.test.js && npm test`
Expected: all pass, including the allowlist check on every stored image.

- [ ] **Step 6: Commit**

```bash
git add server/public/pictures/ingredients catalog/ingredients.json catalog/images.json docs/IMAGE_CREDITS.md
git commit -m "data(catalog): add ingredient photos and replace non-commercial ones"
```

---

### Task 5: Provenance document and repository text

**Files:**
- Modify: `docs/IMAGE_CREDITS.md` (regenerated by the script on every run)
- Modify: `README.md` (one paragraph, near the catalog/data section)
- Create: `docs/impl/2026-12-01-catalog-images.md`
- Modify: `docs/KNOWN_ISSUES.md`

- [ ] **Step 1: Regenerate the credits document from `catalog/images.json`**

The script writes two tables (dishes, ingredients) with columns `Entry | File | Licence | Author | Source | Article`, sorted by entry name. No hand-maintained rows: the file is fully generated, so the test in Task 1 is the only guard needed.
Expected: every stored photo appears with all six columns filled.

- [ ] **Step 2: Count the result**

Run: `cd server && node -e "const c=require('./config/catalog').loadCatalog();console.log({dishes:c.dishes.filter(d=>d.image).length,ingredients:c.ingredients.filter(i=>i.image).length})"`
Expected: the real numbers, which become the floors in Task 3 Step 3.

- [ ] **Step 3: Add the README paragraph** stating the source (Wikimedia Commons via Wikipedia lead image), the licence allowlist, the placeholder fallback, and the command to refetch.
- [ ] **Step 4: Add the attribution line to `docs/KNOWN_ISSUES.md`** — CC BY/BY-SA photos need visible attribution before a public launch; today the credits live in `docs/IMAGE_CREDITS.md` only.
- [ ] **Step 5: Write `docs/impl/2026-12-01-catalog-images.md`** with counts before/after, rejected entries and why, licences used, and any entry left on the placeholder.
- [ ] **Step 6: Commit**

```bash
git add README.md docs/IMAGE_CREDITS.md docs/KNOWN_ISSUES.md docs/impl/2026-12-01-catalog-images.md
git commit -m "docs(catalog): document image sourcing and attribution"
```

---

### Task 6: Full verification on the live stack

**Files:** none; verification only.

- [ ] **Step 1: Run every suite**

Run: `cd server && npm test`; `dotnet run --project db_seed_tests`; `cd web_ui && npx vitest run`; `cd flutter_web_dev && flutter test`
Expected: server all pass, `ALL CHECKS PASSED`, 82 pass, 95 pass.

- [ ] **Step 2: Rebuild the local stack and reseed**

Run: `docker compose up -d --build server`, then the reset from `/api/admin/reset`, then the demo-activity seeder.
Expected: reset detail counts 101 ingredients and 90 dishes; health counts unchanged.

- [ ] **Step 3: Check the board and a dish page in the browser**

Open `http://localhost:3000`, sign in `demo` / `demo1234`, open the board and three dish pages — one Vietnamese, one Korean, one Japanese.
Expected: photos render, no broken `img` requests in the network log, no placeholder on those three pages.

- [ ] **Step 4: Open the PR**

Title: `Add licensed photos for the remaining dishes and ingredients`. Body: counts before/after, licence mix, rejected entries, tests, repo size delta.

---

## Self-review

- Coverage: 78 dishes (Task 3), 69 missing ingredients plus 14 NC/ND replacements and the orphan credit (Task 4), provenance document (Task 5), tests (Tasks 1 and 4), live verification and PR (Task 6). All three user answers (dishes + ingredients, 900 px, placeholder fallback) are pinned in Global Constraints.
- Step scan: each step is one run or one file decision. The two fuzzy spots — which photo a search returns, and the visual check — are pinned to an explicit accept/reject rule and a concrete command, not left as "handle carefully".
- Type consistency: `slugify`, `isAllowedLicence`, `normaliseLicence`, `creditRow` are defined once in Task 1 and consumed by name in Tasks 2 and 4. The script flags `--kind`, `--only`, `--force`, `--dry-run` are declared once.
- Review Focus: wrong-article photo (Task 3 Step 2, Task 4 Step 4), fair-use file (Task 2 resolution rule), missing attribution (Task 5 Step 4), rerun duplication (`--force` rule), missing credit row (Task 1 test).
- Proportion: about 150 lines of code and one generated document; the plan's code blocks are the test file only.
