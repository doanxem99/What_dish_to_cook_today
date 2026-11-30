# Catalog expansion

Date: 2026-11-30
Branch: `data/ingredients-expansion`

## Goal

Grow the shared catalog in four phases without changing existing entries. Phase 1 adds
Vietnamese pantry ingredients and sourced nutrition. Later phases add dishes and a demo
activity that exercises the bigger catalog.

## Phases

1. **Ingredients.** Add 26 Vietnamese pantry items to `catalog/ingredients.json` and
   `catalog/nutrition.json`, append-only after the existing 38 rows. Record USDA FoodData
   Central ids and descriptions in `docs/catalog-sources.md`. Keep existing rows
   byte-identical. Update hardcoded 38/13 assertions to derive from the catalog.
2. **Vietnamese dishes.** Add 25 Vietnamese dishes with amounts, steps and images.
3. **Foreign dishes.** Add 4 groups of 10 dishes from other cuisines.
4. **Demo activity.** Seed activity (posts, votes, comments) so the public site shows a
   lived-in catalog.

## Phase 1 scope

Files modified:

- `catalog/ingredients.json`: append 26 rows with `name`, `name_vi`, `type`,
  `short_detail`, `short_detail_vi`, `nutrition`, `image` (empty string).
- `catalog/nutrition.json`: append the same 26 names with `description` and `per_100g`,
  values identical to the ingredient rows.
- `docs/catalog-sources.md`: new file. One row per ingredient with USDA `fdcId`,
  USDA description or the label named as the source.
- `server/config/catalog/validate.js`: replace fixed counts with floors
  (`>= 60` ingredients, `>= 13` dishes) so later phases do not need another edit.
- `server/test/catalog.test.js`: count test asserts floors; file-order test still checks
  row 0 and row 37 and adds a check for the last appended row.
- `server/test/backups.test.js`: reset count assertions derive from `loadCatalog()`.
- `db_seed_tests/Program.cs`: count checks derive from `catalog.Ingredients.Count` /
  `catalog.Dishes.Count`; fixture archive counts stay fixed because the fixture file is
  frozen. Seed round-trip counts derive from the catalog.

Out of scope: dishes, amounts, images, demo activity.

## Data rules

- USDA FoodData Central, `dataType` Foundation or SR Legacy, per 100 g.
- Six nutrient fields: calories (kcal), protein (g), fat (g), carbs (g), fiber (g),
  sodium (mg).
- No USDA match (oyster sauce): use the label value and mark the source as the label.
- No fabricated image paths; `image` stays `""`.
- Short details are one honest sentence in English and Vietnamese.

## Verification

- `cd server && npm test` - all pass.
- `dotnet run --project db_seed_tests` - `ALL CHECKS PASSED`.
- `cd web_ui && npx vitest run` - all pass.
- `node` one-off: `loadCatalog()` returns 64 ingredients, `validateCatalog()` returns `[]`.
- `git diff --stat` shows existing ingredient rows untouched (append-only diff).

## Success criteria

- Ingredient count 64 (38 + 26).
- Every new ingredient has six numeric nutrients and a matching `nutrition.json` row.
- Every new ingredient has a source line in `docs/catalog-sources.md`.
- No existing catalog row changes.
