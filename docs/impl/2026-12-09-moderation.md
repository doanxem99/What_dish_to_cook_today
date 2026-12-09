# Implementation: content reports and hiding

Implements Phase 2 of `.superpowers/sdd/2026-12-09-hardening/brief-2.md`.

Goal: a signed-in user reports a comment or dish post once; an admin reviews the queue and
hides or dismisses it; hidden content leaves every public list while its author still sees it
flagged.

## Files

| File | Responsibility |
|---|---|
| `server/config/database/connection.js` | `report` model with unique reporter/target index; `hidden` on `comment` and `dish_post` |
| `server/routes/api/report.js` | `POST /api/report`: validate, dedupe, create |
| `server/config/moderation/hide.js` | hide a comment or dish post, recompute the best post |
| `server/routes/api/admin.js` | report queue, hide/dismiss actions, open count in health |
| `server/routes/api/dish_profile.js` | comment list visibility, hidden filter on best post, `is_hidden` flags |
| `server/routes/api/dish_selection.js` | hidden filter on selection and homemade |
| `server/routes/api/dish_search.js` | hidden filter on best posts |
| `server/routes/api/dish_suggestions.js` | hidden filter on suggestion candidates |
| `server/app.js` | mount report route and its 20 per hour limiter |
| `web_ui/src/views/dish_detail_view.vue` | report buttons, confirm, thanks notice, hidden flags |
| `web_ui/src/views/admin/admin_reports.vue` | status filter, target, reason, reporter count, hide/dismiss |
| `web_ui/src/api/admin.js` | reports list and resolve calls |
| `web_ui/src/components/admin/admin_format.js` | target and reason label helpers |
| `web_ui/src/views/admin/admin_layout.vue` | reports tab with the open count |
| `web_ui/src/router/routes.js` | `/admin/reports` |
| `server/public/i18n/en.json`, `vi.json` | report copy in both languages |

## Interfaces

### Schema

```
report: {
  target_type: 'comment' | 'dish_post',
  target_id: String,
  reporter_id: ObjectId(user),
  reason: 'spam' | 'abuse' | 'wrong' | 'other',
  note: String (max 500),
  status: 'open' | 'hidden' | 'dismissed' (default open),
  created_at, updated_at: Date
}
index: (reporter_id, target_type, target_id) unique
index: (status, created_at)
comment.hidden: Boolean
dish_post.hidden: Boolean
```

### Endpoints

`POST /api/report` (session, 20 per hour per user), body
`{ target_type, target_id, reason, note? }`.

- 401 without a session, 400 for a bad type, id, reason or note > 500.
- 404 when the target row does not exist.
- 200 `{status:'ok'}` for a new report and for a repeat; the body never names the reporter.

`GET /api/admin/reports?status=open|hidden|dismissed` (admin) ->
`{ rows, total, page: 1 }`; one row per target, newest report first:

```
{ id, target_type, target_id, target_label, reason, note, status, reporters, created_at }
```

`POST /api/admin/reports/:id/hide` and `/dismiss` (admin) -> 200
`{target_type, target_id, status}`; 404 for an unknown report; both idempotent; audited as
`report.hide` / `report.dismiss` with the target type and id.

### Hide semantics

- `comment.hidden = true`: out of the public comment list; its author still receives it with
  `is_hidden: true`.
- `dish_post.hidden = true`: out of selection, search, homemade, suggestions and the best-post
  read. `is_best_post` is cleared. If it was the dish's best post, the next visible post with
  the most points becomes best; with none, `best_post_id` is cleared and `is_need_update` set.
- Dismiss changes report status only.

## Tasks

1. [x] Schema. Failing proof: report route create test cannot write a `Report` row.
2. [x] `POST /api/report` with validation and dedupe. Tests: create, repeat, missing target,
   bad reason, note over 500, anonymous.
3. [x] Hide helper. Tests: comment hidden; best post moves to next visible by points; no visible
   post clears `best_post_id` and sets `is_need_update`.
4. [x] Admin queue and actions. Tests: admin-only list, grouped reporter count, hide audit,
   dismiss keeps content, unknown id 404.
5. [x] Public filters and author visibility. Tests: comment filter excludes hidden for guests and
   other users, author sees `is_hidden`; selection, homemade, search and suggestion filters carry
   `hidden: {$ne: true}`; post detail and mine expose `is_hidden`.
6. [x] UI and copy. Vitest: label helpers; i18n parity tests. Live headless Chrome renders
   `/admin/reports` with both resolved rows and the dish page shows the report links and the
   hidden flag.

## Verification

- `cd server && npm test` -> 380 tests, 380 pass, 0 fail (fix round 2 included).
- `cd web_ui && npx vitest run && npm run build` -> 22 files, 146 tests pass; build succeeds.
- Live: report a demo comment as demo_a, hide as demo, public list loses it, demo_a sees it
  flagged, `/admin/reports` renders. Dismiss leaves a second comment public.

## Decisions

- The UI files every report with reason `other`; the API accepts the full enum for other clients.
  Upgrade when the report dialog grows a reason picker.
- The hide action does not schedule an AI reindex. The moderation queue covers lists and search;
  AI retrieval of hidden text is a Phase 3 concern.
- Dismissing an already hidden target keeps it hidden and only closes the reports.
- Fix round 1: target ids are lowercased before validation, dedupe and store. AI reads
  (`tools.js`, `embeddings.js`) exclude hidden posts and comments, and a hide deletes the
  affected post/dish embedding rows through `embeddings.deleteTarget`.
- Fix round 2: the hide path uses `embeddings.deleteTargetRows`, an exact
  `(target_type, target_id)` delete with no cascade, so sibling post vectors survive.
  `deleteTarget` keeps the cascade for the indexer and delegates to the exact helper.

## Risks and limits

- The report limiter state is in-process like every Phase 1 limiter.
- `shortcut: report queue loads the newest 200 reports, paginate when the queue grows`.
- Hiding a comment does not decrement `dish_post.comments`, so the stored counter can include
  hidden rows. No current screen reads that field as a public total.
- AI tools and embeddings apply `hidden: {$ne: true}` (fix round 1). A hide also deletes the
  target's `ai_embedding` rows until the reindex rebuilds the visible passages.
