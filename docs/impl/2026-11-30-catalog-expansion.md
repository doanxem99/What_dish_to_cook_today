# Catalog expansion, phase 1: ingredients

Plan: `docs/superpowers/plans/2026-11-30-catalog-expansion.md`
Goal: grow `catalog/ingredients.json` from 38 to 64 Vietnamese pantry ingredients with
USDA-sourced nutrition, without changing any existing row.

## Files

- `catalog/ingredients.json`: append 26 ingredient rows.
- `catalog/nutrition.json`: append the matching 26 nutrition rows.
- `docs/catalog-sources.md`: USDA `fdcId`, description, or label source for each new row.
- `server/config/catalog/validate.js`: replace fixed counts with floors.
- `server/test/catalog.test.js`: floor counts, appended-row order, floor mutation.
- `server/test/backups.test.js`: reset counts from `loadCatalog()`.
- `db_seed_tests/Program.cs`: catalog and seed counts from the loaded catalog.

## Tasks

- [x] Count test fails at the floor (`catalog.test.js`, `validate.js`).
- [x] Append 26 rows to both catalog files.
- [x] Write `docs/catalog-sources.md`.
- [x] Update backup and C# count assertions.
- [x] `cd server && npm test`: all pass.
- [x] `dotnet run --project db_seed_tests`: `ALL CHECKS PASSED`.
- [x] `cd web_ui && npx vitest run`: all pass.

## Verification

Run the three commands above, plus `node -e` loading the catalog and printing the count and
`validateCatalog()` result. Expected: 64 ingredients and `[]`.

## Accepted risks

- `catalog/nutrition.json` keeps a second copy of the numbers; the existing validator keeps the
  two copies equal.
- Glutinous rice flour: USDA Foundation 1104867 reports no fiber value; recorded as 0.
- Glass noodle and wood ear values are for the dry product, which is how both are sold.
- Straw mushroom uses the canned, drained USDA record because no raw record exists.
- Banana blossom has no USDA record; value comes from a canned-product label.

## Outcome

Shipped 64 ingredients (38 existing + 26 appended) and 13 unchanged dishes.

- `server npm test`: 230 pass, 0 fail.
- `dotnet run --project db_seed_tests`: `ALL CHECKS PASSED`.
- `web_ui npx vitest run`: 9 files, 82 tests pass.
- `validateCatalog(loadCatalog())` returns `[]`.

Deviations: `server/config/catalog/validate.js` was changed from fixed counts to floors
(60 ingredients, 13 dishes) so later phases do not need another edit. Banana blossom uses a
product label because USDA has no record. Straw mushroom, wood ear and glass noodle use dried
or canned USDA records that match how the ingredient is sold. Existing docs that still say
"38 ingredients" were left for the phase that changes the dish list.
