# Thumbnail cache lifecycle — implementation

**Goal:** serve thumbnails with one-day freshness plus cheap revalidation, and give the cache folder a
manual pruner. Implements [docs/superpowers/plans/2026-12-05-thumb-cache-lifecycle.md](../superpowers/plans/2026-12-05-thumb-cache-lifecycle.md).

## Files

| File | Responsibility |
|---|---|
| `server/config/image/thumbnails.js` | Return the cache file size-backed ETag beside the rendered path. |
| `server/routes/api/image.js` | New `Cache-Control`, `ETag`, `If-None-Match` → 304. |
| `server/test/thumbnails.test.js` | Header value, 200 then 304, stale ETag 200. |
| `server/config/image/cache_cleanup.js` | Pure selector for expired cache files; target guard. |
| `server/test/thumb_cache_cleanup.test.js` | Selector and guard tests. |
| `server/scripts/cleanup-thumbs.mjs` | `--days`, `--all`, `--dry-run`, `--dir`; prints files, count, bytes. |
| `docs/API.md`, `README.md`, `docs/KNOWN_ISSUES.md` | Document the new lifecycle and pruner. |

## Interfaces

- `renderThumbnail(serverRoot, storedPath, width, format)` resolves `{ path, etag }`, where `etag` is
  `"<sourceMtimeMs>-<width>-<format>-<size>"` and `size` is the cache file's size after it exists.
- `selectExpired(entries, cutoffMs)` — `entries` are `{ name, stats }`; returns the entries that are
  regular files, not symlinks, named `*.webp` or `*.jpg`, with `stats.mtimeMs < cutoffMs`.
- `resolveCacheTarget(serverRoot, requested)` returns the absolute `.thumbs` path, or `null` when
  `requested` leaves `server/public/.thumbs`.

## Tasks

- [x] Failing tests: new `Cache-Control`, 200 then 304 with the returned ETag, stale ETag is 200.
- [x] Implement ETag and conditional response; green tests.
- [x] Update `docs/API.md` and `README.md`.
- [x] Failing tests for `selectExpired` and `resolveCacheTarget`.
- [x] Implement selector and `cleanup-thumbs.mjs`; green tests.
- [x] Update `README.md` and `docs/KNOWN_ISSUES.md`.
- [x] `cd server && npm test`, `cd web_ui && npx vitest run`, container checks.

## Verification

- `cd server && npm test` → 315 pass, 0 fail.
- `cd web_ui && npx vitest run` → 21 files, 138 tests pass.
- Container, phase 1: first request 200 with
  `ETag: "1796139484000-320-webp-17716"` and the one-day header; the same request with
  `If-None-Match` answered 304 with no body. Replacing the source bytes gave
  `ETag: "1796401527131.4463-320-webp-11844"` and different bytes; restoring the original file
  returned the original ETag and bytes.
- Container, phase 2: `--days=0 --dry-run` listed the three seeded `.webp` files and
  `3 file(s), 40338 byte(s)`. `--all` removed them and `ls -A` showed 0. Requesting all 88 dish
  `profile_image` thumbs at 320 then regenerated 88 cache files with 0 non-200 answers.
- Safety: `--dir=public` exited 1 with `Refusing to clean public: target must stay inside ...`.
  Selector tests cover directories, symlinks, non-cache extensions, new files and exact cutoff.

## Accepted risks

- A cache file pruned while a request is reading it can fail that one request; it regenerates next
  time. Hot entries are pruned on purpose.
- `mtimeMs` granularity on some filesystems can keep an old ETag after a same-size replace inside one
  clock tick; the cache key already has the same limit.
- The pruner is manual; a hosted deployment must schedule it. Recorded in `docs/KNOWN_ISSUES.md`.
- `--dir` exists so a prune target can be checked and tested; it still refuses anything outside
  `server/public/.thumbs` and re-checks the real path of an explicit target.
