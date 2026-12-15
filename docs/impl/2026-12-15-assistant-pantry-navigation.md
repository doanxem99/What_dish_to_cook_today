# Assistant pantry action navigation - implementation record

**Goal:** Navigate to Dishes after an assistant pantry fill only when the message also asked for dish ideas.

**Plan:** `docs/superpowers/plans/2026-12-15-assistant-pantry-navigation.md`

## Files

- `server/config/ai/intent.js` - `wantsDishes(message)` phrase list in EN and VI.
- `server/config/ai/chat.js` - `tagActionIntents(actions, message)` adds `openDishes` to `select_ingredients` actions before `done`.
- `web_ui/src/components/ask_panel.vue` - `applyIngredients` closes the panel and pushes `/dishes` when `openDishes` is true.

## Tests

- `ai_intent.test.js` - `wantsDishes` true for suggest/find/what-can-I-cook and VI phrases; false for board-only sentences.
- `ai_chat.test.js` - `tagActionIntents` flags only `select_ingredients`.
- `ask_panel.test.js` - `applyIngredients` pushes `/dishes` with `openDishes`, stays put without it.

## Verification

- Server intent + chat: 45 passed after red on the two new tests.
- Web panel tests: 16 passed after red on the navigation test.
- Full local run excluding `ai_index_job.test.js` (needs a local Mongo the WSL relay no longer provides): server 406 passed; web 158 passed.
- Browser, Answer and act:
  - "Add them to my board and suggest dishes." -> `/dishes`, panel closed.
  - "Add them to my board." -> stayed on `/`, panel open, board filled.

## Note

- The action is tagged at the `tool` event, not only at `done`. The client applies the card as soon as the tool event arrives; the later `done` copy is deduped by signature, so a flag added only there never reached the applied action.
