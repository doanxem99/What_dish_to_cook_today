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

## Dish sources

Each dish was checked against Vietnamese and English Wikipedia plus a cooking reference.
Where Wikipedia has no article for the exact dish, the closest article or the Vietnamese dish
list is recorded. Cooking references are Hungry Huy search pages, opened on 2026-11-30.

| Dish | Vietnamese Wikipedia | English Wikipedia | Cooking reference |
|---|---|---|---|
| Bún bò Huế | https://vi.wikipedia.org/wiki/B%C3%BAn_b%C3%B2_Hu%E1%BA%BF | https://en.wikipedia.org/wiki/B%C3%BAn_b%C3%B2_Hu%E1%BA%BF | https://www.hungryhuy.com/?s=bun+bo+hue |
| Cao lầu | https://vi.wikipedia.org/wiki/Cao_l%E1%BA%A7u | https://en.wikipedia.org/wiki/Cao_l%E1%BA%A7u | https://www.hungryhuy.com/?s=cao+lau |
| Mì Quảng | https://vi.wikipedia.org/wiki/M%C3%AC_Qu%E1%BA%A3ng | https://en.wikipedia.org/wiki/M%C3%AC_Qu%E1%BA%A3ng | https://www.hungryhuy.com/?s=mi+quang |
| Bún riêu cua | https://vi.wikipedia.org/wiki/B%C3%BAn_ri%C3%AAu | https://en.wikipedia.org/wiki/B%C3%BAn_ri%C3%AAu | https://www.hungryhuy.com/?s=bun+rieu |
| Hủ tiếu Nam Vang | https://vi.wikipedia.org/wiki/H%E1%BB%A7_ti%E1%BA%BFu | https://en.wikipedia.org/wiki/Kuyteav | https://www.hungryhuy.com/?s=hu+tieu+nam+vang |
| Chả cá Lã Vọng | https://vi.wikipedia.org/wiki/Ch%E1%BA%A3_c%C3%A1_L%C3%A3_V%E1%BB%8Dng | https://en.wikipedia.org/wiki/Ch%E1%BA%A3_c%C3%A1_L%C3%A3_V%E1%BB%8Dng | https://www.hungryhuy.com/?s=cha+ca+la+vong |
| Bánh cuốn | https://vi.wikipedia.org/wiki/B%C3%A1nh_cu%E1%BB%91n | https://en.wikipedia.org/wiki/B%C3%A1nh_cu%E1%BB%91n | https://www.hungryhuy.com/?s=banh+cuon |
| Xôi xéo | https://vi.wikipedia.org/wiki/X%C3%B4i | https://en.wikipedia.org/wiki/X%C3%B4i | https://www.hungryhuy.com/?s=xoi+xeo |
| Cơm hến | https://vi.wikipedia.org/wiki/C%C6%A1m_h%E1%BA%BFn | https://en.wikipedia.org/wiki/C%C6%A1m_h%E1%BA%BFn | https://www.hungryhuy.com/?s=com+hen |
| Cơm gà Hội An | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/List_of_Vietnamese_dishes | https://www.hungryhuy.com/?s=com+ga+hoi+an |
| Gà kho gừng | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/Kho_%28cooking_technique%29 | https://www.hungryhuy.com/?s=ga+kho+gung |
| Thịt kho trứng | https://vi.wikipedia.org/wiki/Th%E1%BB%8Bt_kho_tr%E1%BB%A9ng | https://en.wikipedia.org/wiki/Caramelized_pork_and_eggs | https://www.hungryhuy.com/?s=thit+kho+trung |
| Canh khổ qua nhồi thịt | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/Stuffed_bitter_melon_soup | https://www.hungryhuy.com/?s=canh+kho+qua |
| Canh bầu nấu tôm | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/Calabash | https://www.hungryhuy.com/?s=canh+bau |
| Canh bí đỏ | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/Pumpkin_soup | https://www.hungryhuy.com/?s=canh+bi+do |
| Canh cải | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/Cabbage_soup | https://www.hungryhuy.com/?s=canh+cai |
| Canh chua tôm | https://vi.wikipedia.org/wiki/Canh_chua | https://en.wikipedia.org/wiki/Canh_chua | https://www.hungryhuy.com/?s=canh+chua+tom |
| Cá chiên sả | https://vi.wikipedia.org/wiki/C%C3%A1_chi%C3%AAn | https://en.wikipedia.org/wiki/Fried_fish | https://www.hungryhuy.com/?s=ca+chien+sa |
| Cá hấp gừng | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/Steaming | https://www.hungryhuy.com/?s=ca+hap+gung |
| Tôm ram | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/Kho_%28cooking_technique%29 | https://www.hungryhuy.com/?s=tom+ram |
| Mực xào sa tế | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/Squid_as_food | https://www.hungryhuy.com/?s=muc+xao+sa+te |
| Nghêu hấp sả | https://vi.wikipedia.org/wiki/Ngh%C3%AAu_h%E1%BA%A5p | https://en.wikipedia.org/wiki/Steamed_clams | https://www.hungryhuy.com/?s=ngheu+hap+sa |
| Bò lúc lắc | https://vi.wikipedia.org/wiki/B%C3%B2_l%C3%BAc_l%E1%BA%AFc | https://en.wikipedia.org/wiki/B%C3%B2_l%C3%BAc_l%E1%BA%AFc | https://www.hungryhuy.com/?s=bo+luc+lac |
| Bò xào cần tỏi | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/Stir_frying | https://www.hungryhuy.com/?s=bo+xao+can+toi |
| Sườn xào chua ngọt | https://vi.wikipedia.org/wiki/Heo_x%C3%A0o_chua_ng%E1%BB%8Dt | https://en.wikipedia.org/wiki/Sweet_and_sour_pork | https://www.hungryhuy.com/?s=suon+xao+chua+ngot |
| Đậu hũ sốt cà | https://vi.wikipedia.org/wiki/%C4%90%E1%BA%ADu_h%C5%A9 | https://en.wikipedia.org/wiki/Tofu | https://www.hungryhuy.com/?s=dau+hu+sot+ca |
| Cà tím nướng mỡ hành | https://vi.wikipedia.org/wiki/C%C3%A0_t%C3%ADm | https://en.wikipedia.org/wiki/Eggplant | https://www.hungryhuy.com/?s=ca+tim+nuong+mo+hanh |
| Nộm hoa chuối | https://vi.wikipedia.org/wiki/N%E1%BB%99m_hoa_chu%E1%BB%91i | https://en.wikipedia.org/wiki/List_of_Vietnamese_dishes | https://www.hungryhuy.com/?s=nom+hoa+chuoi |
| Gỏi ngó sen | https://vi.wikipedia.org/wiki/Danh_s%C3%A1ch_m%C3%B3n_%C4%83n_Vi%E1%BB%87t_Nam | https://en.wikipedia.org/wiki/Nelumbo_nucifera | https://www.hungryhuy.com/?s=goi+ngo+sen |
| Bánh rán | https://vi.wikipedia.org/wiki/B%C3%A1nh_r%C3%A1n | https://en.wikipedia.org/wiki/B%C3%A1nh_r%C3%A1n | https://www.hungryhuy.com/?s=banh+ran |
| Cháo gà | https://vi.wikipedia.org/wiki/Ch%C3%A1o | https://en.wikipedia.org/wiki/Congee | https://www.hungryhuy.com/?s=chao+ga |
| Bún thang | https://vi.wikipedia.org/wiki/B%C3%BAn_thang | https://en.wikipedia.org/wiki/List_of_Vietnamese_dishes | https://www.hungryhuy.com/?s=bun+thang |
| Phở gà | https://vi.wikipedia.org/wiki/Ph%E1%BB%9F | https://en.wikipedia.org/wiki/Pho | https://www.hungryhuy.com/?s=pho+ga |
| Miến gà | https://vi.wikipedia.org/wiki/Mi%E1%BA%BFn | https://en.wikipedia.org/wiki/Glass_noodles | https://www.hungryhuy.com/?s=mien+ga |
| Bún chả cá | https://vi.wikipedia.org/wiki/B%C3%BAn_ch%E1%BA%A3_c%C3%A1 | https://en.wikipedia.org/wiki/List_of_Vietnamese_dishes | https://www.hungryhuy.com/?s=bun+cha+ca |
| Bánh bèo | https://vi.wikipedia.org/wiki/B%C3%A1nh_b%C3%A8o | https://en.wikipedia.org/wiki/B%C3%A1nh_b%C3%A8o | https://www.hungryhuy.com/?s=banh+beo |
| Nem rán | https://vi.wikipedia.org/wiki/Nem_r%C3%A1n | https://en.wikipedia.org/wiki/Ch%E1%BA%A3_gi%C3%B2 | https://www.hungryhuy.com/?s=nem+ran |

## Foreign pantry ingredients (phase 3)

The same rules apply: USDA FoodData Central, Foundation or SR Legacy, per 100 g, with the
fdcId and description recorded. Items with no USDA record use a product label average and are
marked `none` in the fdcId column.

| Ingredient | Source | fdcId | USDA description or label |
|---|---|---|---|
| Bok choy | USDA SR Legacy | 170390 | Cabbage, chinese (pak-choi), raw |
| Shaoxing wine | Product label | none | Shaoxing cooking wine, label average per 100 g: 130 kcal, protein 1.6 g, fat 0 g, carbohydrate 5 g, fiber 0 g, sodium 600 mg |
| Five-spice powder | Product label | none | Five-spice powder, label average per 100 g: 314 kcal, protein 9 g, fat 8 g, carbohydrate 50 g, fiber 20 g, sodium 40 mg |
| Sichuan pepper | Product label | none | Sichuan pepper, label average per 100 g: 250 kcal, protein 10 g, fat 8 g, carbohydrate 50 g, fiber 25 g, sodium 20 mg |
| Wonton wrappers | USDA SR Legacy | 172802 | Wonton wrappers (includes egg roll wrappers) |
| Wheat noodles | USDA SR Legacy | 169731 | Noodles, egg, dry, enriched |
| Cornstarch | USDA SR Legacy | 169698 | Cornstarch |
| Sesame oil | USDA SR Legacy | 171016 | Oil, sesame, salad or cooking |
| Hoisin sauce | USDA SR Legacy | 172886 | Sauce, hoisin, ready-to-serve |
| Red curry paste | Product label | none | Thai red curry paste, label average per 100 g: 150 kcal, protein 4 g, fat 7 g, carbohydrate 13 g, fiber 3 g, sodium 3500 mg |
| Green curry paste | Product label | none | Thai green curry paste, label average per 100 g: 120 kcal, protein 4 g, fat 5 g, carbohydrate 12 g, fiber 3 g, sodium 3800 mg |
| Galangal | Product label | none | Fresh galangal, label average per 100 g: 70 kcal, protein 1.5 g, fat 0.5 g, carbohydrate 15 g, fiber 2 g, sodium 5 mg |
| Palm sugar | Product label | none | Palm sugar, label average per 100 g: 375 kcal, protein 0 g, fat 0 g, carbohydrate 93 g, fiber 0 g, sodium 30 mg |
| Kimchi | USDA SR Legacy | 170392 | Cabbage, kimchi |
| Gochujang | Product label | none | Gochujang, label average per 100 g: 220 kcal, protein 5 g, fat 3 g, carbohydrate 42 g, fiber 3 g, sodium 3500 mg |
| Gochugaru | Product label | none | Gochugaru, label average per 100 g: 280 kcal, protein 12 g, fat 8 g, carbohydrate 50 g, fiber 25 g, sodium 50 mg |
| Korean rice cakes | Product label | none | Korean rice cakes (tteok), label average per 100 g: 230 kcal, protein 4 g, fat 0.5 g, carbohydrate 51 g, fiber 1 g, sodium 10 mg |
| Nori | Product label | none | Dried nori sheets, label average per 100 g: 300 kcal, protein 29 g, fat 3 g, carbohydrate 44 g, fiber 33 g, sodium 1100 mg |
| Miso | USDA SR Legacy | 172442 | Miso |
| Dashi stock | Product label | none | Dashi stock, label average per 100 g: 4 kcal, protein 0.5 g, fat 0 g, carbohydrate 0.3 g, fiber 0 g, sodium 500 mg |
| Panko | USDA SR Legacy | 174928 | Bread, crumbs, dry, grated, plain |
| Mirin | Product label | none | Mirin, label average per 100 g: 250 kcal, protein 0.2 g, fat 0 g, carbohydrate 43 g, fiber 0 g, sodium 10 mg |
| Udon | Product label | none | Cooked udon noodles, label average per 100 g: 130 kcal, protein 4 g, fat 0.4 g, carbohydrate 27 g, fiber 1 g, sodium 200 mg |
| Soba | USDA SR Legacy | 168906 | Noodles, japanese, soba, dry |
| Japanese short-grain rice | USDA SR Legacy | 168931 | Rice, white, short-grain, raw, unenriched |
| Wasabi | USDA SR Legacy | 171831 | Wasabi |
| Doubanjiang | Product label | none | Doubanjiang, label average per 100 g: 180 kcal, protein 12 g, fat 6 g, carbohydrate 20 g, fiber 4 g, sodium 6500 mg |
| Rice vinegar | USDA SR Legacy | 172237 | Vinegar, distilled |
| Wheat flour | USDA SR Legacy | 168894 | Wheat flour, white, all-purpose, enriched, bleached |
| Mango | USDA SR Legacy | 169910 | Mangos, raw |
| Curry powder | USDA SR Legacy | 170924 | Spices, curry powder |
| Potato | USDA SR Legacy | 170026 | Potatoes, flesh and skin, raw |
| Green papaya | USDA SR Legacy | 169926 | Papayas, raw |
| Doenjang | Product label | none | Doenjang, label average per 100 g: 190 kcal, protein 12 g, fat 6 g, carbohydrate 20 g, fiber 5 g, sodium 4000 mg |
| Thai eggplant | Product label | none | Thai eggplant, label average per 100 g: 27 kcal, protein 1 g, fat 0.2 g, carbohydrate 6 g, fiber 3 g, sodium 2 mg |
| Chinese broccoli | USDA SR Legacy | 169404 | Broccoli, chinese, raw |
| Mint | USDA SR Legacy | 173475 | Spearmint, fresh |

### Notes

- Seventeen items have no Foundation or SR Legacy record: the two Thai curry pastes, galangal,
  palm sugar, gochujang, gochugaru, Korean rice cakes, nori, dashi stock, mirin, udon,
  doubanjiang, five-spice powder, Sichuan pepper, Shaoxing wine, doenjang and Thai eggplant. The
  label average is the only source for them, as with banana blossom in phase 1.
- Soba (168906) and short-grain rice (168931) do not report dietary fiber in SR Legacy; fiber is
  recorded as 0, the same rule used for glutinous rice flour.
- Rice vinegar uses the distilled vinegar record because SR Legacy has no rice vinegar entry.
- Wasabi uses record 171831 (prepared wasabi), not the raw root record 168583.
- Wheat noodles use the dry egg noodle record; udon is a different wheat noodle and uses a label.
- Mango uses the SR Legacy raw mango record.
- Green papaya uses the raw papaya record; USDA has no separate unripe-papaya entry.
- Mint uses the spearmint record; it is the mint sold for cooking.
- Massaman curry uses potato, som tam uses green papaya and doenjang jjigae uses doenjang. The
  earlier substitute versions are gone.

## Dish cuisine and cook time

The `cuisine` and `cook_time_minutes` values in `catalog/dishes.json` are our own estimates, not
measured facts. Cuisine records which cooking tradition the dish belongs to, and the cook time
is a home-cook estimate rounded to five minutes, based on the dish's own steps. Treat the time as
a rough guide for filtering, not as a promise about how long a particular cook will need.

## Foreign dish sources (phase 3)

Each dish was checked against Vietnamese and English Wikipedia plus a cooking reference. Where
Vietnamese Wikipedia has no article for the exact dish, the closest article or the cuisine page
is recorded. Cooking references are recipe pages from The Woks of Life, RecipeTin Eats,
Maangchi and Just One Cookbook; RecipeTin Eats search pages are used where the site slug could
not be confirmed. Links were opened on 2026-12-01.

| Dish | Vietnamese Wikipedia | English Wikipedia | Cooking reference |
|---|---|---|---|
| Mapo tofu | https://vi.wikipedia.org/wiki/%C4%90%E1%BA%ADu_ph%E1%BB%A5 | https://en.wikipedia.org/wiki/Mapo_tofu | https://www.woksoflife.com/mapo-tofu/ |
| Kung pao chicken | https://vi.wikipedia.org/wiki/%E1%BA%A8m_th%E1%BB%B1c_Trung_Qu%E1%BB%91c | https://en.wikipedia.org/wiki/Kung_Pao_chicken | https://www.woksoflife.com/kung-pao-chicken/ |
| Tomato egg stir-fry | https://vi.wikipedia.org/wiki/C%C3%A0_chua | https://en.wikipedia.org/wiki/Stir-fried_tomato_and_scrambled_eggs | https://www.woksoflife.com/tomato-egg/ |
| Pork and ginger congee | https://vi.wikipedia.org/wiki/Ch%C3%A1o | https://en.wikipedia.org/wiki/Congee | https://www.woksoflife.com/congee-recipe/ |
| Scallion pancakes | https://vi.wikipedia.org/wiki/%E1%BA%A8m_th%E1%BB%B1c_Trung_Qu%E1%BB%91c | https://en.wikipedia.org/wiki/Cong_you_bing | https://www.woksoflife.com/scallion-pancakes/ |
| Char siu | https://vi.wikipedia.org/wiki/X%C3%A1_x%C3%ADu | https://en.wikipedia.org/wiki/Char_siu | https://www.woksoflife.com/char-siu-chinese-bbq-pork/ |
| Wonton noodle soup | https://vi.wikipedia.org/wiki/Ho%C3%A0nh_th%C3%A1nh | https://en.wikipedia.org/wiki/Wonton_noodles | https://www.woksoflife.com/wonton-soup/ |
| Eggplant in garlic sauce | https://vi.wikipedia.org/wiki/C%C3%A0_t%C3%ADm | https://en.wikipedia.org/wiki/Yuxiang | https://www.woksoflife.com/eggplant-garlic-sauce/ |
| Yangzhou fried rice | https://vi.wikipedia.org/wiki/C%C6%A1m_rang | https://en.wikipedia.org/wiki/Yangzhou_fried_rice | https://www.woksoflife.com/fried-rice/ |
| Hot and sour soup | https://vi.wikipedia.org/wiki/Canh_chua | https://en.wikipedia.org/wiki/Hot_and_sour_soup | https://www.woksoflife.com/hot-sour-soup/ |
| Pad thai | https://vi.wikipedia.org/wiki/Pad_Th%C3%A1i | https://en.wikipedia.org/wiki/Pad_thai | https://www.recipetineats.com/chicken-pad-thai/ |
| Green curry | https://vi.wikipedia.org/wiki/C%C3%A0_ri_xanh | https://en.wikipedia.org/wiki/Green_curry | https://www.recipetineats.com/thai-green-curry/ |
| Massaman curry | https://vi.wikipedia.org/wiki/C%C3%A0_ri_Massaman | https://en.wikipedia.org/wiki/Massaman_curry | https://www.recipetineats.com/massaman-curry/ |
| Tom yum | https://vi.wikipedia.org/wiki/Tom_yum | https://en.wikipedia.org/wiki/Tom_yum | https://www.recipetineats.com/tom-yum-soup/ |
| Tom kha | https://vi.wikipedia.org/wiki/Tom_kha_kai | https://en.wikipedia.org/wiki/Tom_kha | https://www.recipetineats.com/?s=tom+kha |
| Pad kra pao | https://vi.wikipedia.org/wiki/%E1%BA%A8m_th%E1%BB%B1c_Th%C3%A1i_Lan | https://en.wikipedia.org/wiki/Pad_kra_pao | https://www.recipetineats.com/?s=pad+kra+pao |
| Som tam | https://vi.wikipedia.org/wiki/G%E1%BB%8Fi_%C4%91u_%C4%91%E1%BB%A7 | https://en.wikipedia.org/wiki/Som_tam | https://www.recipetineats.com/?s=som+tam |
| Khao soi | https://vi.wikipedia.org/wiki/Khao_soi | https://en.wikipedia.org/wiki/Khao_soi | https://www.recipetineats.com/?s=khao+soi |
| Larb | https://vi.wikipedia.org/wiki/L%E1%BA%A9u | https://en.wikipedia.org/wiki/Larb | https://www.recipetineats.com/?s=larb |
| Sticky rice with mango | https://vi.wikipedia.org/wiki/X%C3%B4i_xo%C3%A0i | https://en.wikipedia.org/wiki/Mango_sticky_rice | https://www.recipetineats.com/?s=mango+sticky+rice |
| Kimchi jjigae | https://vi.wikipedia.org/wiki/Kimchi_jjigae | https://en.wikipedia.org/wiki/Kimchi-jjigae | https://www.maangchi.com/recipe/kimchi-jjigae |
| Bibimbap | https://vi.wikipedia.org/wiki/Bibimbap | https://en.wikipedia.org/wiki/Bibimbap | https://www.maangchi.com/recipe/bibimbap |
| Bulgogi | https://vi.wikipedia.org/wiki/Bulgogi | https://en.wikipedia.org/wiki/Bulgogi | https://www.maangchi.com/recipe/bulgogi |
| Tteokbokki | https://vi.wikipedia.org/wiki/Tteokbokki | https://en.wikipedia.org/wiki/Tteokbokki | https://www.maangchi.com/recipe/tteokbokki |
| Japchae | https://vi.wikipedia.org/wiki/Japchae | https://en.wikipedia.org/wiki/Japchae | https://www.maangchi.com/recipe/japchae |
| Pajeon | https://vi.wikipedia.org/wiki/%E1%BA%A8m_th%E1%BB%B1c_H%C3%A0n_Qu%E1%BB%91c | https://en.wikipedia.org/wiki/Pajeon | https://www.maangchi.com/recipe/pajeon |
| Kimchi fried rice | https://vi.wikipedia.org/wiki/Kim_chi | https://en.wikipedia.org/wiki/Kimchi_fried_rice | https://www.maangchi.com/recipe/kimchi-fried-rice |
| Doenjang jjigae | https://vi.wikipedia.org/wiki/Doenjang_jjigae | https://en.wikipedia.org/wiki/Doenjang-jjigae | https://www.maangchi.com/recipe/doenjang-jjigae |
| Samgyeopsal | https://vi.wikipedia.org/wiki/Samgyeopsal | https://en.wikipedia.org/wiki/Samgyeopsal | https://www.maangchi.com/recipe/samgyeopsal |
| Dakgalbi | https://vi.wikipedia.org/wiki/Dak_galbi | https://en.wikipedia.org/wiki/Dakgalbi | https://www.maangchi.com/recipe/dakgalbi |
| Miso soup | https://vi.wikipedia.org/wiki/S%C3%BAp_miso | https://en.wikipedia.org/wiki/Miso_soup | https://www.justonecookbook.com/miso-soup/ |
| Chicken teriyaki | https://vi.wikipedia.org/wiki/Teriyaki | https://en.wikipedia.org/wiki/Teriyaki | https://www.justonecookbook.com/teriyaki-chicken/ |
| Oyakodon | https://vi.wikipedia.org/wiki/Oyakodon | https://en.wikipedia.org/wiki/Oyakodon | https://www.justonecookbook.com/oyakodon/ |
| Katsu curry | https://vi.wikipedia.org/wiki/C%C3%A0_ri_Nh%E1%BA%ADt_B%E1%BA%A3n | https://en.wikipedia.org/wiki/Japanese_curry | https://www.justonecookbook.com/katsu-curry/ |
| Tonkatsu | https://vi.wikipedia.org/wiki/Tonkatsu | https://en.wikipedia.org/wiki/Tonkatsu | https://www.justonecookbook.com/tonkatsu/ |
| Gyudon | https://vi.wikipedia.org/wiki/Gy%C5%ABdon | https://en.wikipedia.org/wiki/Gy%C5%ABdon | https://www.justonecookbook.com/gyudon/ |
| Udon noodle soup | https://vi.wikipedia.org/wiki/Udon | https://en.wikipedia.org/wiki/Udon | https://www.justonecookbook.com/udon-noodle-soup/ |
| Soba salad | https://vi.wikipedia.org/wiki/Soba | https://en.wikipedia.org/wiki/Soba | https://www.justonecookbook.com/soba-salad/ |
| Onigiri | https://vi.wikipedia.org/wiki/Onigiri | https://en.wikipedia.org/wiki/Onigiri | https://www.justonecookbook.com/onigiri/ |
| Tamagoyaki | https://vi.wikipedia.org/wiki/Tamagoyaki | https://en.wikipedia.org/wiki/Tamagoyaki | https://www.justonecookbook.com/tamagoyaki/ |
