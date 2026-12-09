# API reference

Base URL: `http://localhost:3000`. All responses are JSON unless stated.
Most routes answer HTTP 200 and describe the outcome in the body
(`{status: N}` or `{isSuccess: bool}`), so check the body, not only the status code.

`(auth)` means the route runs `verifyToken`: the `token` cookie must be present and valid,
and the server overwrites the user id from the token.

## Auth — `/api/auth`

| Method | Path | Body | Answer |
|---|---|---|---|
| POST | `/signin` | `{username, password}` (username may be the email) | `{message, user:{id, username}, roles, must_change_password}` and the `token` cookie; 401 for a wrong password or a disabled account |
| POST | `/signup` | `{username, email, password}` | `{message}`; 400 when a name/email is taken, 500 on other errors |
| POST | `/verifytoken` | – (cookie) | `{message, userid, roles}`; 401 when the cookie is missing or bad |
| GET | `/me` | – (cookie) | `{message, user:{id, username, email, background_image, created_at, roles}, must_change_password}`; `created_at` is null for users created before the field existed |
| POST | `/password` (auth) | `{current_password, new_password}` | `{message}`; 400 for a wrong current password or an empty new one, 403 for a disabled account. Clears `must_change_password`. |
| POST | `/background` (auth) | `{background_image}` | `{message, background_image}`; 400 unless the value starts with `public/gallery/` |
| POST | `/signout` | – | `{message}` and clears the cookie |

## Catalog — `/api/catalog`

| Method | Path | Answer |
|---|---|---|
| GET | `/stats` | `{isSuccess, data:{dishes, ingredients, cuisines:[{cuisine, count}]}}` |

Public counts from the canonical catalog only: no user, job, audit or admin numbers.
`cuisines` keeps the fixed display order `vietnamese, chinese, thai, korean, japanese`.
The payload is cached for the life of the process, so it changes only with a deploy or reset.

## Dishes — `/api/dish`

### Search — `/api/dish/search`

| Method | Path | Answer |
|---|---|---|
| GET | `/` | `[{id, name, short_detail}]` |
| GET | `/keyword` | same (empty keyword) |
| GET | `/keyword/:keyword` | same, regex match on English or Vietnamese name, only dishes with a best post, max 24 after filters |

Search accepts the same filter query as selection (`cuisine`, `max_time`, `min_time`, `cookable`,
`missing`, `photo`, `sort`, `limit`) plus optional `ingredient_ids`: pantry ids joined with `-`, so
`cookable` and `missing` mean the same as on the selection board.

### Selection — `/api/dish/selection`

| Method | Path | Answer |
|---|---|---|
| GET | `/` | `{isSuccess, data:[preview]}` |
| GET | `/ingredients/` | same |
| GET | `/ingredients/:ids` | same, `ids` = Mongo ids joined with `-` |
| GET | `/homemade` | `{isSuccess, data:[preview]}` — best posts whose author is neither the seed admin nor `unknow` |

Every route accepts the filter query, all combined with AND:

| Query | Meaning |
|---|---|
| `cuisine` | one of `vietnamese`, `chinese`, `thai`, `korean`, `japanese`; any other value is 400 |
| `max_time` | keep dishes with `cook_time_minutes <= max_time` |
| `min_time` | keep dishes with `cook_time_minutes >= min_time` |
| `cookable` | `1` or `true`: only dishes with no missing pantry ingredient |
| `missing` | non-negative number: keep dishes missing at most this many ingredients |
| `photo` | `1` or `true`: only dishes with a profile image |
| `sort` | `match` (default, by pantry match), `quickest` (cook time, unknown last), `name`, or `votes` (points descending, then name) |
| `limit` | integer 1–100: keep only the first rows after filtering and sorting; any other value is 400 |

Bad filter input answers `400 {isSuccess:false, detail}`, not the route's usual 500.
A dish with no catalog metadata (a user-created dish) has `cuisine` and `cook_time_minutes` null,
so a cuisine or time filter hides it rather than dropping the rest of the board.

A preview carries `id, name, name_vi, short_detail, short_detail_vi, profile_image, servings,
nutrition, match_count, total_ingredients, matched_ids, missing_ids, cuisine, cook_time_minutes,
points, ingredients_detail, missing`. `points` is the vote count on the best post;
`cuisine` and `cook_time_minutes` come from the catalog metadata by dish name and are null when
unknown.

### Suggestions — `/api/dish/suggestions`

| Method | Path | Query | Answer |
|---|---|---|---|
| GET | `/` (auth) | `ingredients` = Mongo ingredient ids joined with `,`; `limit` 1–5, default 3 | `{rows:[{dish_id, name, name_vi, image, servings, score, reasons}]}` |

Candidates are dishes whose best post uses at least one pantry ingredient. `score` =
`2 * matched ingredients + 3 (cooked in the last 90 days) + 1 (any of its ingredients picked
recently) + 0.1 * post points`. `reasons` is a subset of `matches_pantry`, `cooked_before`,
`picked_before`, `popular` (top third of candidate points, never a zero-point dish), in that
order. Rows sort by score, then points, then name. 400 for an ingredient id that is not an
ObjectId, 401 without a session; a missing or empty pantry answers `{rows: []}`. Ids that are
well formed but unknown are ignored. No model call.

### Profile — `/api/dish/profile`

| Method | Path | Body | Answer |
|---|---|---|---|
| POST | `/create_dish` (auth) | `{name, ingredients:[], short_detail, profile_image, display_blocks:[]}` | `{status, dish_id, detail}` |
| POST | `/create_dish_post` (auth) | `{dish_id, data:{name, ingredients:[], short_detail, profile_image, display_blocks:[]}}` | `{status, detail, dish_post_id}` |
| GET | `/get_dish/:dish_id` | – | `{status, data:{_id, name, best_post_id}}` |
| GET | `/get_dish_post/:dish_post_id` | – (optional cookie adds the reader's state) | `{status, data:{...post, viewer_voted, viewer_cooked}}`, also increments `views`. Both viewer fields are `true`/`false` for a signed-in reader (`viewer_cooked` means a `dish_cooked` row for that dish today, UTC) and `null` for a guest or a failed state read |
| GET | `/get_best_dish_post` | – | `{status, data:{...post, username, ingredients:[{ingredient_id,name}]}}` |
| GET | `/mine` (auth) | – | `{status, status_code, data:[{id, name, name_vi, short_detail, profile_image, is_best_post, date_time}]}`, newest first, max 50 |
| GET | `/comments/:dish_post_id` | – (optional cookie marks `is_mine`) | `{status, status_code, data:[{id, body, user_id, username, date_time, is_mine}]}`, newest first, max 50 |
| POST | `/comment/:dish_post_id` (auth) | `{body}` (1–1000 characters after trim) | `{status, status_code, data:{...comment}}`; 400 for empty/too long, 404 for an unknown post |
| DELETE | `/comment/:comment_id` (auth) | – | `{status, status_code, data:{deleted:true}}`; 403 for a non-owner, 404 when already gone |
| POST | `/vote/:dish_post_id` (auth) | – | `{status, status_code, data:{voted, points}}`; repeats toggle the vote. 404 for an unknown post |

`status` uses `server/config/enum/profile_enum.js`: for creation `0` success, `1` bad name,
`2` already exists; for post create `0` created, `1` edited, `2` error.
`name` must match `/^[A-Za-z _]+$/` (letters and spaces only).

## Ingredients — `/api/ingredient`

### Search — `/api/ingredient/search`

| Method | Path | Answer |
|---|---|---|
| GET | `/` | `[{id, name}]` |
| GET | `/keyword/:keyword` | same, regex match, max 10, only ingredients with a best post |
| GET | `/ids/:ids` | same, `ids` joined with `-` |

### Selection — `/api/ingredient/selection`

| Method | Path | Answer |
|---|---|---|
| GET | `/` | `{isSuccess, data:[{id, name, type, short_detail, profile_image}]}` |

### Profile — `/api/ingredient/profile`

| Method | Path | Body | Answer |
|---|---|---|---|
| POST | `/create_ingredient` (auth) | `{name, type, short_detail, profile_image}` | `{status, status_code, ingredient_id, detail}` |
| POST | `/create_ingredient_post` (auth) | `{ingredient_id, ingredient_name, data:{type, short_detail, profile_image, display_blocks:[]}}` | `{status, status_code, detail, ingredient_post_id}` |
| GET | `/get_ingredient/:ingredient_id` | – | `{status, status_code, data:{_id, name, best_post_id}}` |
| GET | `/get_ingredient_post/:ingredient_post_id` | – | `{status, status_code, data:{...post}}` |
| GET | `/mine` (auth) | – | `{status, status_code, data:[{id, name, name_vi, type, short_detail, profile_image, is_best_post, date_time}]}`, newest first, max 50 |

Creating a post for a pair that already exists edits the existing post instead
(`unique_id = "<parent id>_<user id>"`). There is no separate update route.

## Reports — `/api/report`

| Method | Path | Body | Answer |
|---|---|---|---|
| POST | `/` (auth) | `{target_type, target_id, reason, note?}` | `{status:"ok"}`; 400 for a bad type, id, reason or note, 404 for a missing target |

`target_type` is `comment` or `dish_post`; `target_id` is that row's Mongo id; `reason` is one of
`spam`, `abuse`, `wrong`, `other`; `note` is optional text of at most 500 characters. One reporter
may report one target once: a repeat answers `{status:"ok"}` and writes nothing. The route needs a
session, is rate-limited, and never returns the report row or the reporter. Errors use the profile
envelope `{status:2, status_code, detail}`.

## Templates — `/api/template`

| Method | Path | Answer |
|---|---|---|
| GET | `/ingredient` | ingredient editor template |
| GET | `/dish` | dish editor template |
| GET | `/image_block` | image block template |

## Upload — `/api/gallery_upload`

| Method | Path | Body | Answer |
|---|---|---|---|
| POST | `/temporary` (auth) | multipart, field name `file` | `{isSuccess, path}` with `path` relative to `server/`, e.g. `public/gallery/temporary/...` |

Allowed extensions: `png`, `jpg`, `jpeg`. Maximum size 5 MB. The file starts in the temporary
folder and is moved to its final folder by the profile create/update routes.

## Images — `/api/image/thumb`

| Method | Path | Query | Answer |
|---|---|---|---|
| GET | `/thumb` | `path` (required), `w` (optional) | image bytes; `{isSuccess:false, detail}` on failure |

`path` is a stored path relative to `server/`, such as `public/pictures/dish.jpg` or
`public/gallery/...`. It must start with `public/` and resolve inside `server/public`; a traversal
attempt answers 400. `w` is the target width in pixels and must be one of `160`, `320`, `480`,
`640`, `960`; it defaults to `480`. Any other value answers 400 with
`w must be one of 160, 320, 480, 640, 960`.

The thumbnail keeps the source aspect ratio and is never upscaled beyond the source width. When
the request's `Accept` header contains `image/webp` with a non-zero quality the answer is WebP
quality 78; otherwise it is JPEG quality 80. The response carries `Content-Type` matching the
format, `Vary: Origin, Accept` and
`Cache-Control: public, max-age=86400, stale-while-revalidate=604800`.

A thumbnail is fresh for one day; after that the browser may keep serving its copy while it
revalidates in the background for up to seven more days, and the replacement shows on the first load
after that check, so up to eight days in the worst case. The `ETag` is
`"<source mtimeMs>-<width>-<format>-<cache file size>"`: a request whose `If-None-Match` matches
answers 304 with no body and the same headers (a comma-separated list and a weak `W/` prefix are
accepted), and because it follows the source modification time a replaced photo gets a new ETag
without a version in the URL.

| Status | When |
|---|---|
| 200 | thumbnail bytes |
| 304 | `If-None-Match` matches the current ETag; no body |
| 400 | `path` missing, not under `public/`, or `w` not one of the five widths |
| 404 | source file does not exist |
| 422 | source is not a decodable image, or larger than 40 megapixels |
| 503 | render queue full; retry later |

The source is checked before the cache is read, so a deleted source answers 404 even while its
old thumb is on disk. Cache files are written on first request to `server/public/.thumbs/` and
keyed by a hash of the normalised stored path, width, format and source modification time, so
replacing a photo yields a new key and fresh bytes. Superseded files stay until
`node scripts/cleanup-thumbs.mjs` prunes them; see the thumbnail section of
[README.md](../README.md).

## Translation — `/api/translate`

| Method | Path | Body | Answer |
|---|---|---|---|
| POST | `/` | `{text, source: "en"\|"vi", target: "en"\|"vi"}` | `{text}` translated |

Proxies a LibreTranslate-compatible service set in `TRANSLATE_URL`. Without it the route answers
503 with a clear message and the editor keeps translation off. Text is limited to 2000 characters.

## AI - `/api/ai`

Every route runs `verifyToken`. While `AI_ENABLED` is false the entire router answers
`404 {error:{code:"ai_not_configured", message:"AI is not enabled"}}`. During maintenance the
maintenance gate answers 503 like any other public `/api/*` route. Errors use
`{error:{code, message}}`.

| Method | Path | Body / query | Answer |
|---|---|---|---|
| GET | `/status` | - | `{enabled, capability, quota:{used, limit, remaining, resets_at}}` |
| POST | `/chat` | `{message, mode?, capability, locale, dish_id?, pantry_count?}` | SSE stream, see below; 400 bad input, 403 `ai_disabled` (switch, user, or budget), 429 `quota_reached` with `resets_at` |
| GET | `/conversation` | - | `{messages, capability, quota}`; each message carries `role, content, mode, mode_source, citations, tool_summary, stopped, created_at` |
| DELETE | `/conversation` | - | `{status:"ok"}` |
| DELETE | `/data` | - | `{status:"ok", deleted:{conversation, calls, chat_events}}`; removes the caller's transcript, `ai_call` rows and `user_event` chat rows; cooking history, votes and comments stay; today's used quota is kept; daily `ai_quota` counters survive; a second call answers zeros; still answers with `AI_ENABLED` off |
| POST | `/capability` | `{capability}` | `{status:"ok", capability}`; 400 for an unknown level |
| POST | `/events` | `{type, target_id, dish_post_id?}` | `{status:"ok"}`; `type` is `dish_viewed`, `dish_cooked`, `dish_saved` or `ingredient_picked`; 400 when the target does not resolve. `dish_saved` toggles: the first call saves with today's row and answers `{status:"ok", saved:true}`, the second unsaves, removes every saved row for that dish and answers `{saved:false}` |
| GET | `/events` | `?page=&type=&target_id=&pageSize=` | `{rows, total, page}`, newest first, names hydrated; `pageSize` is 1–100 (default 25); `type` and `target_id` narrow within the caller's own rows, and unknown types answer 400 |
| DELETE | `/events` | - | `{status:"ok", deleted}` |

`POST /chat` accepts an optional `mode` (`cook`, `walkthrough`, `help`), `capability`
(`read_only`, `prepare`, `act_freely`), `locale` (`en`, `vi`), a message of 1-2000 characters
after trim, and optional `dish_id` / `pantry_count` context.

Omit `mode` and the server infers it: keyword rules first, then cosine similarity against
per-mode prototype sentences with the same `bge-m3` embeddings, then a context default. The
resolved mode and where it came from (`rules`, `embedding`, `default`, or `user` when the client
sent one) travel in the `meta` frame and are stored on the call. `walkthrough` pre-fetches
`get_dish` when the message or `dish_id` resolves a catalog dish.

The answer is `text/event-stream` with named frames:

| Event | Data |
|---|---|
| `meta` | `{mode, mode_source, embed_down, tool_summary}` - `embed_down` true means Ollama was unreachable and retrieval fell back to tools |
| `tool` | `{name, summary, citations, action}` - one per executed tool; citations carry validated dish or ingredient ids |
| `token` | `{text}` - reply delta |
| `done` | `{citations, actions, quota}` - terminal frame on success |
| `error` | `{status, code, message}` - terminal frame on failure |

Citations use `{target_type:"dish"|"ingredient", id, name, name_vi}`; clients build links only
from those ids. `action` is `{type:"select_ingredients"|"open_dish"|"start_draft", apply, ...}`.
The client may apply `select_ingredients` in `act_freely`; `start_draft` never applies itself.
A stop aborts the stream and keeps the partial message with `stopped: true`.
Stopped and failed replies do not consume quota; only completed turns count, per UTC day.

AI data is kept until its owner deletes it. `DELETE /conversation` clears only the transcript,
`DELETE /events` clears only the cooking history, and `DELETE /data` removes the transcript,
`ai_call` rows and chat events for the caller in one call. The wipe copies today's used count to
`user.ai_quota_floor` and keeps the daily `ai_quota` counters, so it does not reset the daily
quota or drop in-flight reservations. Cooking history and `chat_message` events keep the 90-day
`user_event` TTL; the conversation and usage rows have none. `DELETE /data` still answers while
`AI_ENABLED` is off.

## Health - `/api/health`

| Method | Path | Answer |
|---|---|---|
| GET | `/` | `{status:"ok", uptime_s}` |

Public liveness only: no counts, no latency, no user data. The Docker and Compose healthchecks
read it, and it keeps answering while maintenance mode is on.

## Admin — `/api/admin`

Every route runs `requireAdmin`: a valid `token` cookie, an existing account, not disabled, and
the `admin` role. Authenticating failures answer 401 (`unauthorized`) and 403 (`forbidden`);
errors always use `{error: {code, message}}`. Success bodies are plain objects. No password
hash, token or AI prompt text is ever returned.

| Method | Path | Body / query | Answer |
|---|---|---|---|
| GET | `/health` | – | probes and counts, see below; 200 |
| GET | `/jobs` | `?type=&status=&page=` | `{rows, total, page}`, newest first, 25 per page |
| POST | `/jobs/recalc-best-post` | `{ingredient_id}` | job row, 202; 400 bad id, 404 unknown ingredient |
| POST | `/jobs/thumb-cleanup` | – | `thumb_cleanup` job row, 202; removes cache files older than `THUMB_CLEANUP_DAYS` |
| GET | `/reports` | `?status=open\|hidden\|dismissed` | `{rows, total, page}`; one row per target, newest first, max 200, `status` omitted lists every state |
| POST | `/reports/:id/hide` | – | `{status:"hidden", target_type, target_id}`, 200; hides the comment or dish post, clears it from best-post selection, drops its AI rows and closes every report on that target; 404 unknown report |
| POST | `/reports/:id/dismiss` | – | `{status:"dismissed", target_type, target_id}`, 200; keeps the content and closes every report on that target; 404 unknown report |
| POST | `/backup` | – | job row, 202 |
| GET | `/backups` | – | `{rows, total}` newest first |
| GET | `/backups/:id` | – | gzip archive download with its filename; 404 unknown id |
| POST | `/restore` | `{backup_id, confirm:"RESTORE"}` | job row, 202; 400 wrong confirm, 404 unknown id, 409 a job is running |
| POST | `/reset` | `{confirm:"RESET"}` | job row, 202; 400 wrong confirm, 409 a job is running |
| GET | `/users` | `?q=&page=` | `{rows, total, page}`; rows hold `id, username, email, created_at, is_disabled, must_change_password, roles, ai_disabled, ai_daily_limit`, never the password hash |
| POST | `/users/:id/role` | `{admin: true\|false}` | user row, 200; 400 not a boolean, 404 unknown user, 409 self-demote or last admin |
| POST | `/users/:id/disabled` | `{disabled: true\|false}` | user row, 200; 400 not a boolean, 404 unknown user, 409 self-disable or last admin |
| POST | `/users/:id/password` | – | `{password, user}`, 200; the temporary password is shown once and `must_change_password` is set |
| GET | `/audit` | `?action=&actor=&page=` | `{rows, total, page, actions}`, newest first, 25 per page; each row carries `target_label` resolved from `target_type`/`target_id` (`user`, `ingredient`, `dish`, `dish_post`, `ingredient_post`, `comment`, `backup`, `job`), `actions` is the distinct action list for the filter |
| GET | `/ai/usage` | - | `{configured, enabled, budget_usd, month_cost_estimate, budget_reached, totals:{calls, tokens_in, tokens_out, cost_estimate, errors}, by_day:[{day, model, calls, tokens_in, tokens_out, cost_estimate, errors, avg_latency_ms}], recent:[{id, created_at, provider, model, mode, capability, latency_ms, tokens_in, tokens_out, cost_estimate, status, error_code}]}`; never prompt or reply text |
| POST | `/ai/enabled` | `{enabled: boolean}` | `{enabled}`; writes the `ai_enabled` setting and an `ai.enabled` audit row; 400 for a non-boolean |
| POST | `/ai/users/:id` | `{disabled?, daily_limit?}` | updated user row; `daily_limit` is `null` (default) or an integer 0-1000; writes `user.ai`; 400 bad input, 404 unknown user |
| POST | `/ai/reindex` | - | `ai_index` job row, 202; queues a full rebuild and writes `job.ai_index` |

`/health` answers:

- `version`, `uptime_s`.
- `disk_free_bytes`, `thumbs_bytes`, `thumbs_files`, `memory_rss_bytes`: numbers for the runbook;
  the thumbnail walk reports zero when the cache folder is missing.
- `database`: `{ok, latency_ms}` from a ping.
- `counts`: `{users, ingredients, dishes, dish_posts, comments, votes}`.
- `translation`: `{ok, configured, languages}` or `{ok:false, configured, error}`. The base URL is
  derived from `TRANSLATE_URL` by stripping `/translate`; `configured` is false when the variable is
  unset, so the page names the right fix. The probe caches for 30 s and never runs on the 15 s page
  poll.
- `ai`: `{configured, enabled, budget_reached, provider, model}`. `configured` is `AI_ENABLED`,
  `enabled` also includes the admin `ai_enabled` setting, and `budget_reached` compares the
  month's estimated spend with `AI_MONTHLY_BUDGET_USD`.
- `backup`: `{dir_writable, dir, last, error}`.
- `maintenance`: `{on, reason, job_id, updated_at}`. `reason` is the server's sentence (`catalog
  reset` or `catalog restore`) and `job_id` is the job that owns the flag.
- `last_reset`: the newest reset job summary or `null`.

Every admin mutation writes an `audit_log` row with the acting admin from `req.current_user`.
Content writes append the same log: a successful `create_dish`, `create_dish_post`,
`create_ingredient` or `create_ingredient_post` writes one row (`dish.create`, `dish_post.create`,
`dish_post.edit`, `ingredient.create`, `ingredient_post.create`, `ingredient_post.edit`) and a
deleted comment writes `comment.delete`. The edit actions mark a post upsert that updated an
existing post. Every detail is capped at 80 characters plus `...`.
A refused create writes no row; a comment row keeps the excerpt in `detail` because the comment
is gone by the time the row is read, and the excerpt is prefixed `comment: ` so it cannot be
mistaken for a live body. A failed audit write is logged and does not fail the request.
Reset and restore run in the job queue and write a backup first; while one runs, the public API
answers 503 and `/api/health`, `/api/auth/*` and `/api/admin/*` keep working.

## Web pages

| Method | Path | Answer |
|---|---|---|
| GET | `/` | Vue build (`server/web_ui/index.html`) with SPA fallback; `/admin` and `/change-password` are client routes of that build |
| GET | `/flutter` | Flutter build (`server/web/index.html`) and its assets, with a shell fallback for deep links |
| GET | `/web`, `/web/*` | 301 redirect to `/flutter/` |
| GET | `/public/*` | uploaded images and `i18n/en.json`, `i18n/vi.json` |

The `/worker` WebSocket endpoint was removed: admin operations run in-process through the job
queue, and the desktop tools are an offline repair kit.

