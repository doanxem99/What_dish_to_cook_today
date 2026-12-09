# Abuse protection, moderation and operations Implementation Plan

**Goal:** Make the site safe to expose: stop scripted abuse, let people report content and editors act on it, and make the running system observable and self-maintaining.

**Architecture:** Three independent layers. Middleware adds rate limits, security headers and compression in front of every route. A report collection plus admin endpoints adds a review queue, and a `hidden` flag on comments and dish posts removes reported content from public lists and from best-post selection. Operations adds a scheduled thumbnail cleanup job, size-based log rotation, a persistent cache volume and an optional alert webhook, plus a runbook.

**Tech Stack:** Express 5, `express-rate-limit`, `helmet` (CSP off), `compression`, Mongoose 9, Vue 3, `node --test`.

**Spec:** the risk review in this conversation and `docs/KNOWN_ISSUES.md`.

## Global Constraints

- Three new runtime dependencies only: `express-rate-limit`, `helmet` (configured without CSP, because both clients ship inline bootstrap scripts), `compression`. No other dependency.
- Rate limits are per route class and keyed by IP (and user id where authenticated), return 429 with `Retry-After` and the existing error envelope shape.
- Security headers must not break either client: no CSP, no COEP; keep `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `X-Powered-By` removed, HSTS only when `TRUST_PROXY=1`.
- Rate limit state is in-process; a restart clears it. Acceptable single-instance; documented as the scale limit.
- Moderation: a user can report a comment or a dish post once; admins resolve reports in `/admin/reports`; editor-scoped moderation is a follow-up. Hidden content disappears from public lists, search, homemade and best-post selection, and the author keeps seeing it flagged as hidden.
- Operations changes must be safe by default: cleanup scheduler on a 24 h interval, pruner keeps 30 days, alert webhook optional and fire-and-forget.
- New copy in both catalogues; Vietnamese correct.

## Review Focus

- A limiter that counts the wrong key (shared NAT, proxy IP, missing `trust proxy`) locks out real users; a limiter that counts after parsing the body still lets a 5 MB upload through.
- Security headers that break Flutter or the admin downloads silently.
- Hidden content must not vanish from the author's own view, and hiding a best post must move `best_post_id`, not leave a dangling pointer.
- Reports must not become a spam channel: rate-limited, deduplicated, and never exposing the reporter.
- Cleanup scheduler must not run twice, must not run during a restore, and must survive a restart without a duplicate job.
- Alert webhook must never block a request or leak stack traces or secrets.

---

## Phase 1: Abuse protection

**Files:** `server/package.json`, `server/app.js`, new `server/config/security/rate_limit.js`, `server/config/security/headers.js`, `server/config/security/compression.js`; tests `server/test/rate_limit.test.js`, `server/test/security_headers.test.js`.

- [ ] Tests first: a fake clock/store proves the window, key isolation (IP vs IP+user), 429 shape and `Retry-After`; header test asserts the four headers and absence of `X-Powered-By`, and that `/api/health` is not limited.
- [ ] Limiter: login 20/15 min per IP; signup 5/h; password change 10/h per user; comments 30/h per user; uploads 40/h; AI chat 30/h per IP plus the existing per-user quota; global 600/min per IP. Skip `/api/health`, `/public`, built clients.
- [ ] Wire in `app.js` before body parsing for the upload route, after cookie parsing for the authenticated classes; add `app.set('etag', 'strong')` only if it does not conflict.
- [ ] Headers + compression: `helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false })`, compression with a 1 KB threshold and `image/*` excluded, `res.removeHeader('X-Powered-By')`.
- [ ] Verify in the container: 21 logins → 429; repeated comments → 429; headers present on `/` and `/api/dish/selection`; gzip present for JSON and absent for JPEG; Flutter boots and Vue loads.
- [ ] Commit `feat(security): limit abuse, add headers and compress text`.

## Phase 2: Moderation

**Files:** `server/config/database/connection.js` (report schema, hidden flags), new `server/routes/api/report.js`, `server/routes/api/admin.js` (queue), `server/routes/api/dish_profile.js` (filter hidden, recalc best post), `server/routes/api/dish_selection.js`, `server/routes/api/dish_search.js`, `web_ui/src/views/admin/admin_reports.vue`, admin nav/route, report buttons on comment and dish detail, i18n.

- [ ] Tests: report create/dedupe; cannot report a missing target; admin-only list/resolve; hide removes from comments list, homemade, search, selection and moves `best_post_id`; dismiss leaves content; authored view still shows hidden content with a flag; reporter identity never returned to non-admins.
- [ ] Schema: `report` with `target_type`, `target_id`, `reporter_id`, `reason` (enum: spam, abuse, wrong, other), `note` (max 500), `status` (open/hidden/dismissed), timestamps, unique `(reporter_id, target_type, target_id)`. Add `hidden: Boolean` to comment and dish_post.
- [ ] Endpoints: `POST /api/report` (auth, rate-limited 20/h); `GET /api/admin/reports?status=`; `POST /api/admin/reports/:id/hide` and `/dismiss`, audited as `report.hide`/`report.dismiss`.
- [ ] Hide action: set `hidden`, and when the target is a best dish post, choose the next best visible post or clear `best_post_id` with `is_need_update`.
- [ ] UI: report link on each comment and on the dish header (login required, confirm, thanks notice); `/admin/reports` table with target, reason, reporter count, hide/dismiss and confirm; badge on the admin nav.
- [ ] Verify live: report a comment as demo_a, hide it as admin, confirm it disappears for the public and for demo_a it shows as hidden; dismiss path leaves it.
- [ ] Commit `feat(moderation): report content and hide it from the public`.

## Phase 3: Operations

**Files:** `server/config/debug/app_debug.js` (rotation), new `server/config/admin/thumb_cleanup_job.js`, `server/app.js` (scheduler), `server/routes/api/admin.js` (health extras), `docker-compose.yml` (cache volume), new `docs/RUNBOOK.md`, env docs.

- [ ] Tests: rotation keeps N files and bounded size (pure function); the scheduler enqueues once per interval and not while a job is queued; failed job triggers the webhook once; health extras report disk free, cache bytes and process memory.
- [ ] Log rotation: rotate `app_debug` files at `LOG_MAX_BYTES` (default 5 MB), keep `LOG_KEEP` (default 5); tests use a temp directory.
- [ ] Thumb cleanup job: handler calls the existing pruner (`--days` from `THUMB_CLEANUP_DAYS`, default 30); scheduler every `THUMB_CLEANUP_HOURS` (default 24, `0` disables), enqueues only when none is queued or running and maintenance is not active.
- [ ] Alert webhook: `ALERT_WEBHOOK_URL` optional; POST `{app, event, detail, at}` with a 3 s timeout on 5xx responses and failed jobs; never include stack traces, tokens or request bodies; failures are logged and ignored.
- [ ] Compose volume for `/app/public/.thumbs` so the cache survives a recreate; document clearing it.
- [ ] Admin health additions: `disk_free_bytes`, `thumbs_bytes`, `thumbs_files`, `memory_rss_bytes`; keep the existing counts.
- [ ] `docs/RUNBOOK.md`: how to check health, read jobs, rotate logs, run cleanup, set the alert webhook, and the single-instance rate-limit caveat.
- [ ] Verify live: force a failed job and see the webhook fire to a local stub; run the cleanup job from admin and see cache bytes drop; rotate a log by crossing the threshold.
- [ ] Commit `feat(ops): schedule cleanup, rotate logs and expose alerts`.

## Final verification

- [ ] server, web, Flutter suites and `db_seed_tests`; container rebuild
- [ ] Real browser: login rate limit, report → hide → gone for public, admin reports page, Flutter still boots
- [ ] Whole-branch review, then merge
