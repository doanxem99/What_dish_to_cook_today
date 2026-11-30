# Catalog nutrition sources

Nutrition values in `catalog/ingredients.json` and `catalog/nutrition.json` are per 100 g.
USDA records come from FoodData Central (`https://fdc.nal.usda.gov/food-details/<fdcId>/nutrients`),
data type Foundation or SR Legacy. Values were rounded to one decimal for grams and whole
milligrams for sodium.

| Ingredient | Source | fdcId | USDA description or label |
|---|---|---|---|
| Pork ribs | USDA SR Legacy | 167853 | Pork, fresh, spareribs, separable lean and fat, raw |
| Ground pork | USDA Foundation | 2514745 | Pork, ground, raw |
| Duck | USDA SR Legacy | 172410 | Duck, domesticated, meat only, raw |
| Squid | USDA SR Legacy | 174223 | Mollusks, squid, mixed species, raw |
| Crab | USDA SR Legacy | 174204 | Crustaceans, crab, blue, raw |
| Clams | USDA SR Legacy | 174214 | Mollusks, clam, mixed species, raw |
| Tofu | USDA SR Legacy | 172475 | Tofu, raw, firm, prepared with calcium sulfate |
| Eggplant | USDA SR Legacy | 169228 | Eggplant, raw |
| Bitter melon | USDA SR Legacy | 168393 | Balsam-pear (bitter gourd), pods, raw |
| Bottle gourd | USDA SR Legacy | 169232 | Gourd, white-flowered (calabash), raw |
| Pumpkin | USDA SR Legacy | 168448 | Pumpkin, raw |
| Cabbage | USDA SR Legacy | 169975 | Cabbage, raw |
| Banana blossom | Product label | none | Nature's Charm Canned Banana Blossom in Brine, per 100 g: 93 kJ/22 kcal, fat 0.5 g, carbohydrate 3.8 g, fiber 3.3 g, protein 1.5 g, salt 0.8 g (sodium 320 mg) |
| Lotus root | USDA SR Legacy | 169250 | Lotus root, raw |
| Bamboo shoots | USDA SR Legacy | 169210 | Bamboo shoots, raw |
| Wood ear mushroom | USDA SR Legacy | 168581 | Fungi, Cloud ears, dried |
| Straw mushroom | USDA SR Legacy | 168582 | Mushrooms, straw, canned, drained solids |
| Glass noodle | USDA SR Legacy | 174258 | Noodles, chinese, cellophane or long rice (mung beans), dehydrated |
| Sticky rice | USDA SR Legacy | 168883 | Rice, white, glutinous, unenriched, uncooked |
| Glutinous rice flour | USDA Foundation | 1104867 | Flour, rice, glutinous |
| Sesame seeds | USDA SR Legacy | 170150 | Seeds, sesame seeds, whole, dried |
| Peanuts | USDA SR Legacy | 172430 | Peanuts, all types, raw |
| Shallot | USDA SR Legacy | 170499 | Shallots, raw |
| Chili | USDA SR Legacy | 170106 | Peppers, hot chili, red, raw |
| Lime | USDA SR Legacy | 168155 | Limes, raw |
| Oyster sauce | USDA SR Legacy | 174529 | Sauce, oyster, ready-to-serve |

## Notes

- Banana blossom has no USDA Foundation or SR Legacy record. The label value is the only
  non-USDA source in this phase.
- Glutinous rice flour: USDA record 1104867 does not report dietary fiber; it is recorded as 0.
- Wood ear mushroom and glass noodle values describe the dried product, which is how both are
  sold.
- Straw mushroom uses the canned, drained record because USDA has no raw straw mushroom record.
- Ground pork uses the Foundation record; the older SR Legacy ground pork record already backs
  the existing `Pork` row.
