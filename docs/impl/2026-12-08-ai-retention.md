# AI retention until deleted

Implements Phase 2 of
[docs/superpowers/plans/2026-12-08-editor-role-and-ai-retention.md](../superpowers/plans/2026-12-08-editor-role-and-ai-retention.md).

## Goal

Keep AI conversation data until its owner deletes it, and give the profile one control that
removes every AI-owned row for the caller.

## Files

| File | Responsibility |
|---|---|
| `server/routes/api/ai.js` | Add `DELETE /api/ai/data`, caller-scoped and idempotent |
| `server/config/database/connection.js` | Drop the `expires_at` field and TTL index on `ai_conversation` |
| `server/config/ai/chat.js` | Stop writing or refreshing `expires_at` |
| `server/test/ai_data_delete.test.js` | Prove scope, untouched cooking history, idempotency |
| `web_ui/src/api/ai.js` | `deleteAllData()` wrapper |
| `web_ui/src/views/profile_view.vue` | Button, confirm, notice next to the conversation delete |
| `server/public/i18n/en.json`, `vi.json` | Three copy keys |
| `README.md`, `docs/API.md`, `docs/DATA_MODEL.md`, `docs/KNOWN_ISSUES.md` | Retention and metrics note |

## Interface

`DELETE /api/ai/data`, signed in, answers:

```json
{ "status": "ok", "deleted": { "conversation": 1, "calls": 2, "chat_events": 1 } }
```

Deletes only rows whose `user_id` matches the caller: one `ai_conversation`, all `ai_call`,
and `user_event` rows with `type: "chat_message"`. Daily `ai_quota` counters stay, because they
hold in-flight reservations. It never touches
`dish_cooked`, `dish_viewed`, `ingredient_picked`, `dish_saved`, votes or comments.
A second call answers zeros with status 200.

## Tasks

- [x] Failing test: caller-scoped wipe, other user intact, cooking history/votes/comments intact,
      second call zeros, signed-out 401.
- [x] Implement the endpoint; drop the TTL field, index and refresh.
- [x] Profile button, confirm and notice; three keys in both catalogues.
- [x] Docs: retention is until the user deletes it; admin usage totals drop on a wipe.
- [x] Verify: server tests, web tests and build, Flutter tests; live round trip.
      Server 333 pass, web 139 pass, build ok, Flutter 115 pass. Live API round trip passed on the
      Compose stack. The profile button was clicked in a headless Chrome session driven over CDP
      (the in-app browser was disconnected); see the fix wave below.

## Verification

- `cd server && npm test` — all pass, including the new file.
- `cd web_ui && npx vitest run && npm run build` — all pass.
- `cd flutter_web_dev && flutter test` — all pass.
- Live: demo_a asks, deletes AI data, then `/api/ai/conversation` is empty, `ai_call`
  rows are gone, `ai_quota` counters stay, `chat_message` events are gone, cooking history remains.

## Live evidence

- Before: `conv 1, calls 1, quota 1, chat 1, cooked 1`, no `expires_at` written.
- `DELETE /api/ai/data` →
  `{"status":"ok","deleted":{"conversation":1,"calls":1,"chat_events":1}}`.
- After: `conv 0, calls 0, chat 0, quota row kept, cooked 1`; second call returned all zeros.
  Round 2 live: used stayed 2 across the wipe (floor 1 + one call), matching the summed floor.
- The pre-change deployment still had the `expires_at_1` index, matching the documented drop.

## Accepted risks

- A deployment keeps the old `ai_conversation` TTL index until it is dropped by hand:
  `db.ai_conversation.dropIndex('expires_at_1')`. Documented, not run in code.
- Deleting `ai_call` rows lowers the admin usage totals and the monthly budget estimate for
  that user. That is expected: the user asked for the data to be removed.
- A wipe would reset the daily quota, so the day's used count is copied to `user.ai_quota_floor`
  first; `getQuotaStatus` and `reserveQuota` use `floor.used + count(ai_call today)` for the same
  UTC day. Daily `ai_quota` counters are not deleted: they are ephemeral and hold in-flight
  reservations.
- `DELETE /data` is exempt from the router-wide `ai_not_configured` gate: an admin switching the
  assistant off must not make stored AI rows undeletable.

## Fix wave: wipe reachable while the assistant is off

With `AI_ENABLED=false`, `GET /api/ai/status` answers 404, so the profile section used to be
absent and its wipe button was unreachable exactly when the server exemption allowed the wipe.
`web_ui/src/views/profile_view.vue` now records `aiOff` when the status call answers 404 and
renders the section through `showAiSection`, with `showCapability` and `showWipeButton` splitting
the controls:

- capability select and "Delete conversation": only after a successful status;
- "Delete all AI data": present after success or a 404;
- `ask.disabled`: shown when the status answered 404.

`web_ui/src/views/profile_ai.test.js` covers the 404 case. Live check on a local server with
`AI_ENABLED=false`: the wipe button was present, the capability select absent, the confirm dialog
read "Delete your assistant conversation, usage records and chat history? Cooking history stays.",
and the notice "AI data deleted." appeared. With `AI_ENABLED=true` the section was unchanged
(capability select, both buttons, no off note).
