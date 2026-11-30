# Vietnamese dish expansion

Date: 2026-11-30
Branch: `data/vietnamese-dishes`
Plan: `docs/superpowers/plans/2026-11-30-catalog-expansion.md` (phase 2)

## Goal

Add 37 Vietnamese dishes to the shared catalog, with gram amounts for every ingredient, and
raise the validation floor to 50 dishes. Existing rows stay unchanged.

## Files

- `catalog/dishes.json`: append 37 dishes; each has English and Vietnamese name, one-line
  details, 5-7 steps in both languages, catalog ingredient names, empty image.
- `catalog/dish-amounts.json`: one entry per new dish with servings and grams.
- `server/config/catalog/validate.js`: `MIN_DISHES` becomes 50.
- `server/test/catalog.test.js`: dish floor is 50; the floor mutation test now also drops
  dishes to 49.
- `db_seed_tests/Program.cs`: floor check becomes 50.
- `docs/catalog-sources.md`: 37 source rows (Vietnamese Wikipedia, English Wikipedia, Hungry
  Huy search page).

Images: no new files. Commons could not be checked image by image within this phase, so every
new dish keeps the placeholder.

## Tasks

1. Append dish and amount rows; `loadCatalog()` shows 50 dishes and `validateCatalog()` returns
   `[]`.
2. Raise floor and update count tests; the mutation test fails when the catalog drops below 50.
3. Append source rows.

## Verification

- `cd server && npm test` - all pass.
- `dotnet run --project db_seed_tests` - `ALL CHECKS PASSED`.
- `cd web_ui && npx vitest run` - all pass.
- `node` one-off: 50 dishes, 64 ingredients, no validation problems.

## Risks

- Bún bò Huế, bún riêu and chả cá Lã Vọng normally use shrimp paste, which is not in the
  catalog. The recipes leave it out rather than add an ingredient in this phase.
- Cao lầu uses `Rice noodle` because the traditional lye noodle is not in the catalog.
- No new photos: unmatched dishes keep the placeholder image.
