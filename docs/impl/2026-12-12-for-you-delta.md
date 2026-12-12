# For you tonight delta - implementation record

**Goal:** Replace the repeated "uses what you have" chip with each dish's real missing ingredients.

**Plan:** `docs/superpowers/plans/2026-12-12-for-you-delta.md`

## Files

- `server/routes/api/dish_suggestions.js` - match count, total count, missing names.
- `web_ui/src/components/for_you_strip.vue` - delta text, shared-reason filter, hover underline.
- `server/public/i18n/{en,vi}.json` - `forYou.ready`, `forYou.needs`; removed `forYou.reason.matches_pantry`.

## Verification

- `node --test test/dish_suggestions.test.js` - red then 10 passed.
- `npx vitest run src/components/for_you_strip.test.js` - red then 4 passed.
- Full suites: server 405 passed, web green.
- Browser, demo_a with Egg, Rice, Scallion: rows read "needs Beef, Carrot +7", "needs Soy sauce, Cooking oil", "needs Kimchi, Gochugaru +4"; no repeated chip.

## Notes

- The pantry reason is still produced by the API for other clients; the strip hides it.
- A reason held by every row (for example "you picked these") is hidden too, since it is context for the whole card.
