# Catalog images: implementation record

Date: 2026-12-01
Plan: [docs/superpowers/plans/2026-12-01-catalog-images.md](../superpowers/plans/2026-12-01-catalog-images.md)

## Result

| | Before | After |
|---|---|---|
| Dishes with a photo | 12 | 83 of 90 |
| Ingredients with a photo | 32 | 98 of 101 |
| Files from Wikimedia Commons | 0 new | 134 new + 3 replaced |

Seven dishes and three ingredients keep the placeholder. That was the agreed fallback: no photo
beats a wrong one.

## How a photo is chosen

`server/scripts/fetch-catalog-images.mjs` searches the Vietnamese Wikipedia article, then the
English one, then Wikimedia Commons. The file must exist on Commons, so a fair-use upload on a
local wiki is rejected. The licence must be CC0, public domain, CC BY or CC BY-SA; anything with NC
or ND, or without an author, is rejected.

Three rounds of corrections were needed:

1. Wikimedia throttles bursts with HTTP 429; the script now waits on `Retry-After` and retries.
2. Title matching started as "shares one word", which let `Ginger braised chicken` resolve to
   `Red braised pork belly`. It now requires the title to contain the term, or every significant
   word of it.
3. About 30 dishes and 10 ingredients needed an explicit term or an explicit Commons file
   (`QUERY_OVERRIDES` and `--file`), because the catalog name is not the name the photo is filed
   under.

Every downloaded photo was opened and checked by eye. Photos rejected that way included a Korean
pancake for a beef stir-fry, a waterfall for a gourd soup, curry udon for udon soup, raw eggplant
for a grilled dish, a basketball player for panko, and a historical deliveryman for soba.

## Licences

All stored photos pass `isAllowedLicence`. The 14 ingredient photos that were CC BY-NC or
BY-NC-ND (`Tomato`, `Onion`, `Lemongrass`, `Scallion`, `Thai basil`, `Mung bean`, `Tamarind`,
`Cooking oil`, `Star anise`, `Fish`, `Soy sauce`, `Shrimp`, `Egg`, `Rice`) were replaced with
allowed licences or, where no usable photo existed, with the placeholder. One orphan credit
(`Orange`, pointing at a file no ingredient used) was removed.

## Placeholders left

Dishes: Ginger braised chicken, Bottle gourd shrimp soup, Sour shrimp soup, Steamed fish with
ginger, Lotus root salad, Pork and ginger congee.

Ingredients: Dashi stock, Japanese short-grain rice, Green papaya.

Each was searched on both Wikipedias and Commons; the candidates were either the wrong thing, a
non-commercial licence, or missing an author.

## Tests

- `server/test/catalog_images.test.js`: helper rules, licence allowlist, a check that every
  stored photo has a credit row with the same path and an allowed licence, and a check that
  every script-written credit links to a file page on Commons.
- `server/config/catalog/validate.js`: floors at 83 dish photos and 98 ingredient photos, so a
  dropped file or credit row fails the suite.
- Server suite: 257 pass.

## Second pass (2026-12-02)

The seven dishes and three ingredients above were searched again, this time with the Vietnamese
terms on Commons and an explicit `--file` for every accepted photo.

| | Before | After |
|---|---|---|
| Dishes with a photo | 83 of 90 | 88 of 90 |
| Ingredients with a photo | 98 of 101 | 100 of 101 |

Filled: `Ginger braised chicken` (`Gà kho ngũ vị hương`, public domain), `Sour shrimp soup`
(`Canhchua1`, CC BY-SA 2.0), `Steamed fish with ginger` (`Steam fish in home`, CC BY-SA 4.0),
`Lotus root salad` (`Lotussalat`, CC BY-SA 2.0), `Pork and ginger congee`
(`05 Pork Congee rice porridge`, CC BY-SA 2.0), `Japanese short-grain rice`
(`Short-grain rice (japonica)`, CC0), `Green papaya`
(`Carica papaya unripe fruit from Tirupur`, CC BY-SA 4.0).

Bottle gourd shrimp soup keeps the placeholder: no Commons result shows a bottle-gourd soup, and
the only gourd soups found use a different gourd (wax gourd) or a different dish.

Cabbage and pork soup keeps the placeholder: every cabbage-and-pork photo found is either cabbage
rolls in broth or a Chinese ham soup, not the clear `Canh cải` soup with pork ribs.

Dashi stock keeps the placeholder: every dashi photo found is a bottle, a vending machine, a
sauce, or an empty bowl; none shows the clear stock itself.

Final placeholders after the second pass: `Bottle gourd shrimp soup`, `Cabbage and pork soup`,
and `Dashi stock`.

Rejected along the way: a waterfall tagged `Bàu` for the gourd soup, cabbage rolls with pork
(`Canh bap cai cuon thit`) for the cabbage soup, a fish `canh chua` for the shrimp soup, a
branded poster labelled `NÔM LIÊN NGẪU` for the lotus salad, and an empty metal bowl for dashi.

First `Cabbage and pork soup` attempt used `Pork & White Cabbage Soup`, which turned out to be
stuffed cabbage rolls in broth. A review caught it; the file and its credit row were removed and
the floor set to 88.

## Rerun

```bash
cd server
node scripts/fetch-catalog-images.mjs --dry-run
node scripts/fetch-catalog-images.mjs --kind=ingredients --only="Green papaya" --file="File:..."
node scripts/fetch-catalog-images.mjs --doc-only
```
