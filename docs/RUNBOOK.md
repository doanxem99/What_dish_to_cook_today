# Operations runbook

What to check and how to act when this deployment misbehaves. All paths are relative to the
repository root; the container paths are named where they differ.

## Health checks

Two endpoints answer different questions:

- `GET /api/health` is the liveness probe used by Compose. It returns only `status` and
  `uptime_s`, so an external monitor can call it without a session cookie.
- `GET /api/admin/health` is the operator view and needs an admin cookie. It keeps the existing
  counts, report count, translation, AI, backup, maintenance and last-reset fields, and adds four
  numbers:
  - `disk_free_bytes`: free space on the filesystem that holds the server.
  - `thumbs_bytes`: total size of `server/public/.thumbs` (`/app/public/.thumbs` in Compose).
  - `thumbs_files`: number of rendered thumbnails in that folder.
  - `memory_rss_bytes`: resident memory of the Node process.

```bash
curl -s http://localhost:3000/api/health
curl -s -b "token=$TOKEN" http://localhost:3000/api/admin/health
```

A red `database.ok`, a false `backup.dir_writable`, or a shrinking `disk_free_bytes` is the first
signal to investigate. A failed probe is reported as data, not as a 500.

## Job queue

[server/config/admin/jobs.js](server/config/admin/jobs.js) runs queued jobs in process, one at a
time, every two seconds. Rows live in the `adminjobs` collection with `queued`, `running`, `done`
or `failed` and a `detail` or `error` string.

```bash
# Read the queue (25 per page, filter by type or status)
curl -s -b "token=$TOKEN" "http://localhost:3000/api/admin/jobs?status=failed"

# Queue a thumbnail cleanup now (the scheduler also does this daily)
curl -s -X POST -b "token=$TOKEN" http://localhost:3000/api/admin/jobs/thumb-cleanup
```

Reset and restore set the maintenance flag while they run; public API routes answer 503 and only
health, auth and admin stay open. A restart marks any leftover `queued` or `running` row as failed
with `server restarted`; there is no automatic retry, so queue the job again. A failed job is
reported once to the alert webhook, if one is configured.

## Log rotation

[server/config/debug/app_debug.js](server/config/debug/app_debug.js) appends to
`server/config/debug/data/data_debug.txt`. Before each append it checks the live file size:

- `LOG_MAX_BYTES` (default `5242880`, 5 MB) is the rotation threshold.
- `LOG_KEEP` (default `5`) is how many numbered files (`data_debug.txt.1` through `.N`) survive.
  The oldest is deleted first, then the rest shift down and the live file becomes `.1`.

Limits are read at boot, so change the environment and restart the server. Deleting old numbered
files by hand is safe; the logger recreates the live file on the next append. Compose passes both
variables from the root `.env`; see [.env.example](.env.example).

## Thumbnail cleanup

[server/config/admin/thumb_cleanup_job.js](server/config/admin/thumb_cleanup_job.js) prunes
`server/public/.thumbs` using the same selector as
[server/scripts/cleanup-thumbs.mjs](server/scripts/cleanup-thumbs.mjs). It removes only regular
`.webp` and `.jpg` files older than the cutoff, never directories or symlinks.

- `THUMB_CLEANUP_DAYS` (default `30`): age cutoff.
- `THUMB_CLEANUP_HOURS` (default `24`): scheduler interval; `0` turns the scheduler off.
- The scheduler enqueues at most one `thumb_cleanup` job per interval. It skips the tick while a
  `thumb_cleanup` job is queued or running, and while maintenance is active, so it never runs
  during a reset or restore. On boot the last-enqueued time is seeded from the newest
  `thumb_cleanup` job row, so a restart inside the interval does not prune early.

Compose keeps the cache on the `thumb-cache` named volume (`/app/public/.thumbs`), so recreating
the container does not lose it. To clear it completely:

```bash
docker compose down
docker volume rm what-dish-to-cook-today_thumb-cache
docker compose up -d
```

Or prune inside the running container:

```bash
docker compose exec server node scripts/cleanup-thumbs.mjs --all
```

## Alerts

Set `ALERT_WEBHOOK_URL` to receive one JSON POST per incident. With no value, alerts are disabled.

```json
{"app":"what-dish","event":"job_failed","detail":"job backup failed: ...","at":"2026-12-09T12:00:00.000Z"}
```

- Events: `http_5xx` (any finished 5xx response except a deliberate 503) and `job_failed`.
- At most one POST per event and route every 60 seconds. Later ones are dropped and counted in a
  debug log, so an error storm cannot open one socket per failing request.
- Timeout is 3 seconds. Delivery is fire-and-forget; a slow or dead endpoint never blocks a
  request or a job.
- `detail` is one line, truncated to 200 characters. Stack traces, tokens, cookies and request
  bodies are never sent.
- Failures to deliver are logged at debug level and ignored.

## Rate-limit caveat

[server/config/security/rate_limit.js](server/config/security/rate_limit.js) keeps request counts
in process memory. A restart clears every budget, and each Node process counts on its own.

This is correct for the current single-instance deployment. If you run several replicas behind a
load balancer, each replica enforces its own limit, so the effective limit multiplies by the
replica count. Move the store to a shared one (for example Redis) before scaling out. Set
`TRUST_PROXY=1` only when a trusted reverse proxy sets `X-Forwarded-*`, otherwise every client
looks like the proxy and shares one budget.
