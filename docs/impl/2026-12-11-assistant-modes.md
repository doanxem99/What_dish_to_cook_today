# Assistant modes and permission flow - implementation record

**Goal:** Delete the mode chip, lengthen answers, and give the assistant two visible modes with a permission card for actions.

**Plan:** `docs/superpowers/plans/2026-12-11-assistant-modes.md`

## Files

- `server/config/ai/tools.js` - read-only tool set, `needsPermission` on action results.
- `server/config/ai/chat.js` - capability prompt and answer length.
- `web_ui/src/components/ask_panel.vue` - two mode buttons, permission card, denial note.
- `server/public/i18n/en.json`, `vi.json` - new labels.

## Interfaces

- `toolDefinitionsFor('read_only')` returns all six tools.
- `clientAction.needsPermission` is true unless capability is `act_freely`.
- `uiMode` computed: `'answer'` for `read_only`/`prepare`, `'act'` for `act_freely`.
- `allowAction(message, action)`, `denyAction(message, action)`.

## Tasks

- [x] Task 1: server proposal gating and longer answers, with tests.
  - `read_only` exposes all six tools; `needsPermission` true unless `act_freely`; prompt allows eight sentences and a numbered list for steps. Tests red then green; server 402 passed.
- [x] Task 2: two mode buttons, permission card, denial note, i18n, tests.
  - Mode chip and its menu removed; two buttons above the input; permission card with Allow and Not now; denial note. Web 152 passed.
- [x] Task 3: browser check of the five cases.
  - No mode chip; buttons show Answer only / Answer and act with Answer only pressed.
  - Answer only: card showed Allow and Not now, board stayed empty before the click.
  - Not now: card hidden, note "Not applied. The answer above stands.", board unchanged.
  - Answer and act: board showed Egg, Rice, Scallion selected and "Applied to your board."

## Follow-up fix from re-recording

- `get_dish` now returns `steps_text`, a pre-numbered string of the dish steps, and drops blocks with no text in the answer language, so an image caption or a missing translation cannot become a bare number.
- The walkthrough prompt answers the cook's question and copies `steps_text` only when the whole walkthrough is asked for.
- Tests: server 404 passed.

## Verification

- `cd server && node --test test/ai_tools.test.js test/ai_chat.test.js` red then green.
- `cd server && npm test` full green.
- `cd web_ui && npx vitest run` full green.
- Browser: five cases in the plan.

## Risks

- `read_only` now exposes write tools; the client must not auto-apply them.
- Removing `ask.mode.*` keys must not break other components; grep first.

## Progress

(pending)
