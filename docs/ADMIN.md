# Operator and developer guide

Everything the [README](../README.md) deliberately leaves out: the admin area, environment,
deployment migration, backups, catalog data, demo activity, the offline tools and local
development.

## Admin area

The operations board is one glance: four live probes, real counts, and the most recent work. No
decorative charts, no fabricated uptime — each probe names its own fix when it fails.

![Admin overview: status probes, catalog counts and recent jobs](images/admin-overview.jpg)

Backups and the two destructive actions live together, separated from normal work. Reset and
Restore both require the word to be typed, and both write a backup first.

![Backups list and the danger zone with restore and reset](images/admin-backups.jpg)

What the area does:

- **Jobs** are background admin operations only: `backup`, `reset`, `restore`, `recalc_best_post`,
  `thumb_cleanup`. Each row moves queued → running → done/failed within seconds. Creating a dish is
  not a job.
- **Audit** is the record of who did what: admin actions plus content creation and comment
  removal (`dish.create`, `dish_post.edit`, `ingredient.create`, `comment.delete`, …), with a
  readable target, not a raw id.
- **Users** manages admins, editors, disabled accounts and one-time temporary passwords. The last
  admin and your own role cannot be removed. Each row also has an AI switch and a daily message
  limit override.
- **Reports** is the moderation queue. A signed-in user can report a comment or a dish post; an
  admin hides or dismisses it. Hiding removes the item from public lists, search, homemade and the
  assistant, and keeps it visible to its author with a flag.
- **AI** shows calls, latency, tokens, estimated cost and errors from `ai_call`, with a runtime
  switch and an index rebuild. It never shows prompt or reply text. A user who deletes their AI
  data removes their `ai_call` rows too, so these totals drop by that usage.

Rate limits, security headers and compression apply to every route. Limits are per IP and per
user, in-process, so a restart clears them and more than one instance would not share them.

## Environment

Compose reads a root `.env` (template: `.env.example`). Run the API without Docker and it reads
`server/.env` (template: `server/.env.example`) instead. Same names, different file.

| Variable | Default | Meaning |
|---|---|---|
| `JWT_SECRET` | required in Compose | Signs the session cookie. Compose refuses to start without it; a random one would lose logins on restart. |
| `MONGODB_URI` | `mongodb://localhost:27017/what_dish_to_cook_today` | Database. Compose pins `mongodb://mongo:27017/what_dish_to_cook_today`, no `directConnection`. |
| `CORS_ORIGINS` | localhost:3000/5173 | Allowed origins, comma separated. Must include the site's own public origin; any other origin is refused. |
| `ADMIN_USERNAME` | empty | Account promoted to admin on boot when it is set and the account exists. |
| `BACKUP_DIR` | `server/backups` | Where the backup job writes archives. Compose pins `/app/backups` on the `backup-data` volume. |
| `TRANSLATE_URL` | `http://localhost:5000/translate` | LibreTranslate-compatible service. Compose pins `http://libretranslate:5000/translate`. |
| `AI_ENABLED` | `false` | Turns the assistant on. While false the Ask panel is hidden and `/api/ai/*` answers 404. |
| `AI_PROVIDER` | `opencode-go` | Chat provider: `opencode-go` or `ollama`. Embeddings always use Ollama. |
| `OPENCODE_API_KEY` | empty | Key for `opencode-go`; not needed for a local Ollama chat model. |
| `AI_MODEL` | `deepseek-v4.1-flash` | Chat model name. |
| `AI_BASE_URL` | OpenCode Go inference URL | OpenAI-compatible chat endpoint; Compose pins the hosted default. |
| `EMBED_PROVIDER` | `ollama` | Local embedding provider. |
| `EMBED_MODEL` | `bge-m3` | Multilingual embedding model, pulled by the Compose `ollama` service. |
| `OLLAMA_URL` | `http://localhost:11434` | Ollama base URL. Compose pins `http://ollama:11434`. |
| `AI_DAILY_MESSAGE_LIMIT` | `20` | Completed turns per UTC day before 429; an admin can override per user. |
| `AI_MAX_TOOL_ROUNDS` | `3` | Maximum tool rounds in one answer. |
| `AI_MONTHLY_BUDGET_USD` | `10` | Soft stop on the month's estimated spend. |
| `MAINTENANCE_DISABLED` | `0` | Escape hatch for a stuck maintenance flag. |
| `TRUST_PROXY` | unset | Set to `1` behind a reverse proxy so cookies and CORS see HTTPS. Compose forwards it. |
| `LOG_MAX_BYTES` | 5 MB | Rotate a debug log past this size. |
| `LOG_KEEP` | 5 | Rotated log files kept. |
| `THUMB_CLEANUP_HOURS` | 24 | Interval of the thumbnail cleanup job; `0` disables it. |
| `THUMB_CLEANUP_DAYS` | 30 | Age at which cached thumbnails are pruned. |
| `ALERT_WEBHOOK_URL` | empty | Optional POST target for 5xx and failed-job alerts, throttled and redacted. |

Compose pins `MONGODB_URI`, `BACKUP_DIR` and `TRANSLATE_URL` to the service names and volumes it
creates, so `.env` values for those three are ignored. Use `server/.env` when you run the API
without Compose.

`CORS_ORIGINS` needs the site's own origin because the built Vue assets carry `crossorigin` and
send an `Origin` header even from the same host. Only listed origins are accepted; the `Host`
header is caller-controlled and is never used to grant access.

If port 3000 is taken, set `SERVER_PORT=3100` in `.env` (the server keeps listening on 3000
inside the container) and add `http://localhost:3100` to `CORS_ORIGINS`.

`docker compose down -v` removes the stack **and its data**. Use `docker compose down` to keep it.

## Migrating an existing deployment

The `database_control_center` worker and the `/worker` WebSocket endpoint are gone. Admin
operations (reset, backup, restore, recalc best post) now run inside the API server, one at a
time, through the `admin_job` queue.

1. Remove `DATABASE_WORKER_EXE` and `WORKER_WS_URL` from the environment. Nothing reads them.
2. Stop the old Windows worker window. It can no longer connect; use the offline console in
   `database_control_center/` if you need a desktop tool.
3. Old `database_worker_job` rows are not read. Delete that collection after a backup.
4. Add `JWT_SECRET`, `ADMIN_USERNAME` and `BACKUP_DIR`, and set `CORS_ORIGINS` to the site's own
   origin.
5. If the container replaces a local install, copy `server/public/gallery` into the `gallery`
   volume and `server/backups` into `backup-data`, or restore from an archive instead.

A backup made by `db_control` restores through `/admin`, and a server backup restores through
`db_control restore`, because both use the same gzip JSON contract.

## Data, images and backups

The site needs users, roles and seeded content. `server/config/database/connection.js` defines
the collections; `docs/DATA_MODEL.md` explains the fields. `catalog/*.json` is the canonical
catalog: the admin reset, `db_control init` and the Windows console all produce the same 101
ingredients and 90 dishes with nutrition, amounts and images.

The admin reset writes a backup first, then rebuilds the six catalog collections and recreates
their unique indexes. Users, roles, audit rows, jobs, reports and settings survive a reset.

Catalog photos live in `server/public/pictures/` and are credited in
[docs/IMAGE_CREDITS.md](IMAGE_CREDITS.md), which the fetch script generates from
`catalog/images.json`. A photo must be CC0, public domain, CC BY or CC BY-SA; NC, ND and fair-use
files are rejected, and an entry without a usable photo keeps the placeholder instead. Refetch or
fill the gaps with:

```bash
cd server
node scripts/fetch-catalog-images.mjs --dry-run          # what is missing
node scripts/fetch-catalog-images.mjs --kind=dishes      # fetch and credit
node scripts/fetch-catalog-images.mjs --doc-only         # regenerate the credits file
```

Cards request sized thumbnails from `GET /api/image/thumb` instead of the full photo. The server
checks the original first: a missing photo answers 404, and a photo over 40 megapixels answers 422
instead of being decoded. Otherwise it renders the thumb into `server/public/.thumbs/` on first
request and serves it with a one-day freshness window and a source-mtime ETag. After that day the
browser may keep serving its copy while it revalidates in the background for up to seven more days;
the replacement shows on the first load after that check, so up to eight days in the worst case, and
no version is needed in the URL. The cache key includes the source's modification time, so replacing a
photo gives it a new key and the next request renders the new bytes; deleting a photo answers 404
even while its old thumb is still on disk. Cache files are generated, ignored by git and safe to
delete at any time. A replaced photo leaves its old file behind; prune by age with:

```bash
cd server
node scripts/cleanup-thumbs.mjs --dry-run   # list what 30 days of pruning would remove
node scripts/cleanup-thumbs.mjs             # remove thumbs untouched for 30 days
node scripts/cleanup-thumbs.mjs --all       # empty the cache folder
```

`--days=N` changes the age cut-off. `--dry-run` only prints the files, count and bytes. The script
refuses to leave `server/public/.thumbs`, never follows symlinks and removes only `.webp`/`.jpg`
files. Hot thumbs regenerate on their next request. The scheduled `thumb_cleanup` job runs the
same cleanup every 24 hours; a manual run before a backup keeps the folder bounded.

Server backups land in `BACKUP_DIR` (`server/backups` locally, the `backup-data` volume in
Compose). Each is `backup-YYYYMMDD-HHmmss.json.gz`, the newest 10 are kept, and the archive
includes password hashes for `user`, so treat it as sensitive. A restore replaces the catalog
only.

`db_control backup` writes the same `backup-YYYYMMDD-HHmmss.json.gz` name (UTC) in the current
directory unless `--out` names another file, and the Windows console offers that name too. The
admin page lists only that pattern inside `BACKUP_DIR`, so copy an archive made elsewhere into
`BACKUP_DIR` (`server/backups` locally, `/app/backups` in Compose) before restoring it from
`/admin`; an explicit `--out` keeps the name the operator chose.

## Demo activity

The public site can show a lived-in catalog without touching real accounts. The seeder signs up five
accounts (`demo_a` to `demo_e`, password `DemoPass123!`), signs each one in, then adds 40 votes and
15 comments to existing dish posts. A fixed seed chooses the posts, so a fresh run always produces
the same activity. Seeding talks to the running API only; `--clean` reads MongoDB directly.

```bash
cd server
# The server and MongoDB must already be running. MONGODB_URI must name a demo or test database
# and must be the same database the server at --base-url uses.
DEMO_ACTIVITY=yes node --env-file-if-exists=.env scripts/seed-demo-activity.mjs \
  --confirm --base-url http://localhost:3000
```

Remove it again:

```bash
DEMO_ACTIVITY=yes node --env-file-if-exists=.env scripts/seed-demo-activity.mjs \
  --confirm --clean
```

A local Compose stack is production-shaped (`NODE_ENV=production`, stock database name). The guard
refuses it by design; for the local demo only, add `DEMO_ACTIVITY_ESCAPE=yes`. The two explicit
switches (`DEMO_ACTIVITY=yes` and `--confirm`) still apply, and the flag is never used in a real
deployment:

```bash
docker compose exec -T -e NODE_ENV=development -e DEMO_ACTIVITY=yes \
  -e DEMO_ACTIVITY_ESCAPE=yes server \
  node scripts/seed-demo-activity.mjs --confirm --base-url http://localhost:3000
```

`--clean` removes only the five `demo_` accounts, their votes and their comments. It recounts each
affected post's `points` and `comments`, then recomputes `best_post_id` for every affected dish.

Both modes refuse to run unless `DEMO_ACTIVITY=yes` and `--confirm` are present. They also refuse
when `NODE_ENV=production`, or when the `MONGODB_URI` database name does not contain `demo` or
`test`. The command exits with code 2 and prints every unmet gate. Never run it against production
data.

The seeder is not idempotent: a second seed would toggle the existing votes off. Run `--clean` before
seeding again.

## Local development

### Run the API without Docker

Requires Node.js 22+ and MongoDB on `localhost:27017`.

```bash
cd server
npm install
cp .env.example .env        # then set a real JWT_SECRET
npm start                   # http://localhost:3000
```

Optional translation: run a LibreTranslate-compatible service and point `TRANSLATE_URL` at it.

```bash
docker run -d --name libretranslate -p 5000:5000 \
  -e LT_LOAD_ONLY=en,vi -e LT_UPDATE_MODELS=false \
  libretranslate/libretranslate:latest
# server/.env: TRANSLATE_URL = http://localhost:5000/translate
```

Without it the editor's auto-translate toggle reports that translation is unavailable and you
enter both languages yourself. A failure keeps what you typed and says whether the service is not
configured or simply not answering; saving is never blocked.

### Run the Vue client for development

```bash
cd web_ui
npm install
npm run dev                 # http://localhost:5173
```

The API base URL defaults to `http://localhost:3000/`; set `VITE_SERVER_URL` to change it.
The dev server does not serve `/public/i18n/*.json`, so interface keys show raw in `npm run dev`;
the build served by Express is fine.

### Run the Flutter client

Flutter has the assistant too: the same Ask sheet, inferred goal label with override, streamed
answers, citations that open dishes, and profile controls for capability, quota and history. Both
clients read one server contract, so an answer made in one is shown in the other.

```bash
cd flutter_web_dev
flutter pub get
flutter test
flutter build web
# copy build/web/* into server/web/ to serve it at http://localhost:3000/flutter
```

## Offline repair kit

`db_control` is the command line repair kit. It needs only MongoDB; the API server may be down.
The Windows console (`database_control_center`) offers the same operations in tabs: Connection,
Health, Operations and Log. Every destructive action there writes a backup first.

```bash
dotnet build db_control/db_control/db_control.csproj
dotnet run --project db_control/db_control -- health
dotnet run --project db_control/db_control -- init --yes
dotnet run --project db_control/db_control -- backup
dotnet run --project db_control/db_control -- restore --file backup-20261118-090232.json.gz --yes
dotnet run --project db_control/db_control -- recalc-best-post <ingredient_id>
```

Global options: `--uri` (else `MONGODB_URI`, then `mongodb://localhost:27017`), `--db`
(default `what_dish_to_cook_today`), `--json`, `--yes`, `--help`, `--version`.
Exit codes are 0 success, 1 failure and 2 usage error. `init` and `restore` are destructive: pass
`--yes` or type `RESET` / `RESTORE` in a terminal. Without a terminal and without `--yes` they
refuse with exit code 2.

The offline self-check builds and runs without a server or database:

```bash
dotnet run --project db_seed_tests
```

Package the console for a machine without the .NET SDK:

```bash
dotnet publish database_control_center/database_control_center/database_control_center.csproj \
  -c Release -r win-x64 --self-contained
```
