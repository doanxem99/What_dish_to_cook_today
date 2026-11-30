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
