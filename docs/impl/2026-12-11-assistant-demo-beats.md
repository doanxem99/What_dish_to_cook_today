# Assistant demo beats - implementation record

**Goal:** Route short coach follow-ups and draft requests by rule, then record six assistant beats for the demo video.

**Plan:** `docs/superpowers/plans/2026-12-11-assistant-demo-beats.md`

## Files

- `server/config/ai/intent.js` - rule keyword lists for the three modes.
- `server/test/ai_intent.test.js` - rule-tier assertions for the new phrases.

## Interfaces

- `inferMode({ message, locale, context, embedFn })` returns `{ mode, source }`.
- New rules return `{ mode: 'walkthrough', source: 'rules' }` for `what do i do next`, `what do i do`, `next step`, `what now`, `do next`; `{ mode: 'help', source: 'rules' }` for `draft a dish`, `draft a recipe`.

## Tasks

- [x] Task 1: failing tests for short coach follow-ups and draft requests, then keywords in `intent.js`.
  - 2026-12-11: two tests added; `node --test test/ai_intent.test.js` failed 2/9 then passed 9/9; full server suite 401/401.
- [x] Task 2: rewrite `07-assistant` as six beats, record, verify frames, rejoin video.
  - Six beats ship as five feature beats plus the capability control inside the pantry beat.
  - Extra fix found while recording: the draft editor lost the prefill ingredients because Vue Router does not keep the `state` payload; the handoff now travels in the query and the editor fetches names by id. Tests added in `web_ui/src/views/dish_edit_view.test.js` and `ask_panel.test.js`.
  - Final video is 4:40 (279.7 s), not 3:00-3:30: live model latency per answer is about 20 s and the demo keeps it honest.

## Verification

- `cd server && node --test test/ai_intent.test.js` - new tests fail before, pass after.
- `cd server && npm test` - 401 passed.
- `cd web_ui && npx vitest run` - 149 passed.
- `ffprobe` on `what-dish-demo.mp4` - 1280x800, 25 fps, 279.7 s.

## Risks

- New walkthrough keywords could steal a help question; tests cover `how do i create my own dish`.
- Demo quota: demo_a had 13 messages left; six beats plus retries fit one day.

## Progress

(pending)
