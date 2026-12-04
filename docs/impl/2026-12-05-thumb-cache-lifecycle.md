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
- [ ] Failing tests for `selectExpired` and `resolveCacheTarget`.
- [ ] Implement selector and `cleanup-thumbs.mjs`; green tests.
- [ ] Update `README.md` and `docs/KNOWN_ISSUES.md`.
- [ ] `cd server && npm test`, `cd web_ui && npx vitest run`, container checks.

## Verification

- `cd server && npm test` → all pass.
- `cd web_ui && npx vitest run` → all pass.
- Container: two thumb requests give 200 then 304; replacing the source bytes gives a new ETag and
  new bytes.
- Container: `node scripts/cleanup-thumbs.mjs --days=0 --dry-run` lists the thumbs; `--all` empties
  the folder; `/dishes` regenerates them.

## Accepted risks

- A cache file pruned while a request is reading it can fail that one request; it regenerates next
  time. Hot entries are pruned on purpose.
- `mtimeMs` granularity on some filesystems can keep an old ETag after a same-size replace inside one
  clock tick; the cache key already has the same limit.
