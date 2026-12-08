# Known issues and deliberate gaps

State after the audit, cleanup and backend-foundations pass. Items 1-4 record behaviour confirmed
to work; every other item names the failing or missing case so it can be picked up without
re-reading the codebase.

## Correctness

1. **Flutter display blocks are drawn on the routed screen.**
   `flutter_web_dev/lib/screens/dish_detail_screen.dart:502` walks `post.blocks`, `:503` renders a
   `text` block and `:518` renders an `image` block. The unrouted `lib/pages/` tree, whose
   `dish_detail_page.dart` stopped at the name, detail and ingredients, had no inbound reference;
   `lib/pages/dish_detail_page/` was deleted in the Phase 4 cleanup. Its `lib/pages/` siblings are
   still unreferenced and were left in place.
2. **Comments work in both clients.** `web_ui/src/views/dish_detail_view.vue:298` renders the
   form and `:124` submits to `POST /api/dish/profile/comment/:id` (`:129`); the list follows at
   `:315` and each own row deletes through `deleteComment` (`:137`). Flutter matches: the field is at
   `flutter_web_dev/lib/screens/dish_detail_screen.dart:548` and `_submitComment` (`:183`) posts
   the same route. The dead `web_ui/src/components/comment_section.vue` stub is deleted.
3. **Votes work in both clients.** `web_ui/src/views/dish_detail_view.vue:215` binds the button to
   `toggleVote` (`:147`), which posts `/api/dish/profile/vote/:id` (`:151`) and refreshes the
   count. Flutter posts the same route from `_vote`
   (`flutter_web_dev/lib/screens/dish_detail_screen.dart:285`), wired at `:409`.
4. **The navbar search reaches the server.** `web_ui/src/components/navbar.vue:29` pushes
   `/dishes?q=`, and `web_ui/src/views/dishes_view.vue:99` runs
   `GET /api/dish/search/keyword/:q`. The unused `dish_server_action.searchDish` wrapper was
   removed; `flutter_web_dev/lib/screens/dishes_screen.dart:73` calls the same endpoint directly.
5. **Views count every read.** `getDishPostDetail` increments `views` even when the page is the
   editor loading the same post, so editing inflates views.

## Vue UI gaps (plan 2, current state)

- **One catalog, no split left.** The older note about the C# tools holding a small catalog is
  gone: `catalog/*.json` feeds the server reset and both .NET tools. The count is 101 ingredients
  and 90 dishes everywhere.

- **Editor screens are still on the old styling and have no Vietnamese fields.**
  `dish_edit_view.vue`, `ingredient_edit_view.vue`, the generate dialogs and `edit_box` predate the
  new system; they cannot set `name_vi`/`short_detail_vi`, so a dish created there falls back to
  English. Next increment of plan 2. Entry links now exist from dish and ingredient detail.
- **The display face is not self-hosted.** `theme.css` asks for `Be Vietnam Pro` and falls back to
  the system sans; the woff2 needs adding before the typography matches the direction.
- **The thumbnail cache is pruned by hand, not on a schedule.** `server/public/.thumbs/` grows
  with every stored path, width, format and source version that is requested. Replacing a photo
  gives it a new cache key, and deleting a photo answers 404, so the server never serves a stale
  thumb; the browser may still show its cached copy for up to eight days. The superseded files stay
  until `node scripts/cleanup-thumbs.mjs` runs. Run it monthly or before a
  backup, or schedule it, so the folder stays bounded.
- **No "used in" list on ingredient detail.** It needs an endpoint that answers which dishes include
  the ingredient; deferred rather than faked.
- **Votes are not reflected on the board.** `get_best_dish_post` and selection previews rank by
  `points`, but the UI shows the count only on detail.

## Risks

6. **No rate limit or lockout on signin.**
   `server/routes/api/auth.js` compares passwords directly; a script can try unlimited
   combinations. Add per-IP throttling (for example `express-rate-limit`) before any public deploy.
7. **Regex search on user text.** Keywords are escaped now, but `$regex` without an index is a
   full collection scan. Fine for the seeded size; add a text index if the catalog grows.
8. **Auth and the create routes still have no test.** `server/test/file_action.test.js` guards
    the path helper and `ingredient_profile.routes.test.js` guards the removed PATCH endpoint;
    nothing fails when `verifyToken` stops overwriting `req.body.userid`, or when a create route
    loses its middleware. Add a token test with a stubbed user collection.
9. **One seed path, three callers.** `catalog/*.json` plus `shared/Catalog.cs` and
    `shared/DatabaseSeed.cs` feed `db_control init`, the offline console and the admin reset, so
    a new field reaches all three. The remaining risk is a stale binary: an older `db_control`
    build still writes its own short list. Rebuild the tools after changing the catalog.
10. **Git history still contains build output.** The index is clean and `bin/`, `obj/`, `.vs/`,
    `.cxx/` are ignored, but old commits still carry hundreds of megabytes. Use
    `git filter-repo` if the repository must shrink.

- **`audit_log` has no TTL.** Every successful content create appends a row, so the collection
  grows with content; retention is a later task.
- **A deleted comment's audit detail is not a live body.** The row stores `comment: <excerpt>`
  capped at 80 characters plus an ellipsis, because the comment is deleted before the row is
  read. The `comment: ` prefix is the only thing that separates it from a live body; the audit
  page shows it as the target label.

## Lean

11. **Duplicate templates.** `server/config/template/template_dish.js` and
    `template_ingredient.js` are near-copies; so are `dish_profile.js` and
    `ingredient_profile.js`. They must change together today.
12. **Reserved fields that nothing uses:** `ingredient.is_need_update`,
    `dish.is_need_update`, the legacy AI metric columns on `admin_job`, and `role.description`.
13. **None of the linked views are placeholders.** `web_ui/src/views/homemade_dishes_view.vue`
    lists the homemade selection from `GET /api/dish/selection/homemade`, `about_view.vue`
    renders the translated about copy, and `web_ui/src/views/profile_view.vue` shows the signed-in
    account with cover upload, AI capability, history and the user's dishes and ingredients.

## AI assistant

24. **No real-key provider test has run.** Every suite stubs the provider; `node
    server/scripts/ai-check.mjs` reports `skipped: no key` without `OPENCODE_API_KEY`. Live
    tool calling against the default base URL is therefore unverified. Run the check once with
    the intended key before launch.
25. **Flutter's assistant has three narrow gaps.** Action cards render and apply, the history pager
    works, and `pantry_count` now travels with the question. What is missing: the sheet never sends
    `dish_id` because it opens from the navbar rather than a dish page, `start_draft` opens the
    editor without prefilling the draft, and the Flutter profile has no "Delete all AI data"
    button; only the Vue profile offers the full wipe. All three are small follow-ups, not server
    work.
26. **Quota is a UTC day.** `getQuotaStatus` resets at 00:00 UTC, not local midnight, and the
    UI shows the UTC reset time. A user east or west of UTC sees the limit reset mid-day or
    mid-evening.
27. **Cosine retrieval runs in the Node process.** `retrievePassages` loads every
    `ai_embedding` row and scores it in memory; a `shortcut:` note marks the ~20k-row point to
    move to a vector index. The seeded catalog plus docs is far below that, but a large comment
    corpus would raise latency and RAM.
28. **`bge-m3` needs a few GB of RAM.** Compose runs it next to MongoDB and the server on the
    same host. Without enough memory the embedding calls fail, answers fall back to tool-only
    retrieval, and the stream reports `embed_down`.
29. **An existing `ai_conversation` TTL index survives the upgrade.** The schema no longer defines
    `expires_at`, but a deployment created before this change keeps the old `expires_at_1` index,
    so a transcript written before the upgrade still expires when its stored `expires_at` passes.
    New transcripts are not affected. Drop the index once by hand:
    `db.ai_conversation.dropIndex('expires_at_1')`. The server never runs that command.
30. **Deleting AI data lowers the admin usage totals.** `DELETE /api/ai/data` removes the caller's
    `ai_call` rows, so `/api/admin/ai/usage` counts and the month's budget estimate drop by that
    user's usage. That is expected: the user asked for those rows to be removed. The wipe does
    not reset the daily quota: today's used count is copied to `user.ai_quota_floor` first and
    added to the live `ai_call` count; the floor applies only to its own UTC day. Daily
    `ai_quota` counters and their in-flight reservations survive the wipe. `chat_message` events
    keep the 90-day `user_event` TTL.

## Deployment notes

14. **CORS needs the real origins listed.** The server accepts only origins in `CORS_ORIGINS`
    (comma separated). The site's own public origin must be there, because built Vue assets send
    an `Origin` header even from the same host; anything unlisted gets 403 on the API and on asset
    requests, which looks like a blank page. Behind a TLS proxy also set `TRUST_PROXY=1`.
15. **`public/gallery` is a volume in Compose, not a copy.** Existing uploads in a local
    `server/public/gallery` are not carried into the `gallery` volume. Copy them in or restore a
    backup before switching a live install to Compose.
16. **Port 3000 is fixed inside the server.** `server/app.js` listens on 3000, and Compose
    publishes `3000:3000`. Changing the host port is fine; add the new origin to
    `CORS_ORIGINS` at the same time. There is no `PORT` variable.
17. **The old JWT secret is in git history.** Commit `f3738d6` contains
    `JWT_SECRET = 'what-dish-to-cook-today'`. Anyone with a clone can forge tokens if a
    deployment reuses that value. Generate a fresh random secret; never restore the old one.
    History is not rewritten here.
18. **`must_change_password` is enforced by the client guard only.** `verifyToken` rejects a
    disabled account with 401, but it does not refuse a session that only needs a password
    change. The server reports the flag at signin and `/api/auth/me` and clears it on
    `POST /api/auth/password`; other API calls still work. A script that keeps the temporary
    password can use the account. Enforce the flag in `verifyToken` if that matters.
19. **The Vite dev server cannot serve `/public/i18n/*.json`.** Those catalogs live in
    `server/public`, and `/public` belongs to Express, so `npm run dev` renders interface keys
    instead of translations unless a proxy or a copied folder supplies them. The build served by
    Express at `/` is correct.

## Responsive layout

20. **No automated guard for layout.** The 320-1440 px pass was verified with a temporary probe harness that measured header height, overflow and tap targets, then was deleted. Any CSS change can regress it silently; repeat the probe or add a Playwright-style check before touching theme.css media queries.

## Flutter client

21. **Flutter editors are new and lightly exercised.** Phase 3 adds dish and ingredient create/edit, uploads, drag-and-drop, blocks and the translation toggle. The file picker and drag-and-drop were not exercised in a real browser; only unit and widget tests cover the upload path.
22. **Flutter layout is untested in a real browser.** The build is served at /flutter/ and all widget tests pass, but no browser render was captured for this pass. Check /flutter/ at 320 px and 1440 px before claiming parity.

## Data tools

23. **The C# catalog reader mirrors a JSON shape the server does not validate strictly.**
    `shared/Catalog.cs` and `server/config/catalog/validate.js` both read `catalog/*.json`.
    `POST /api/admin/reset` loads and validates the catalog before it sets maintenance or drops
    a collection, but `shared/Catalog.cs` still fails on its own parse. A malformed file still
    fails the C# tools before they write.
- **A catalog reset drops demo activity.** The reset rebuilds `dish_post`, `vote` and `comment`,
  so the seeded votes and comments disappear while the five `demo_` accounts survive. Run the
  seeder with `--clean` first, then without, after a reset.

## Licences

6. **CC BY / CC BY-SA photos are credited on the page.** Both clients render author, licence and a
   source link under the photo on the dish and ingredient pages, and `docs/IMAGE_CREDITS.md` keeps
   the repository record. The remaining gap is the allowlist: NC and ND files are rejected by
   `server/config/catalog/images.js` because a commercial project may not redistribute them, so
   that allowlist is the safeguard.
