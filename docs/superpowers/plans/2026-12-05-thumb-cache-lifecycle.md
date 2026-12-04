# Thumbnail cache lifecycle Implementation Plan

**Goal:** Remove the two stale-cache risks: browsers holding a thumbnail for a year, and the cache folder growing without bound.

**Architecture:** The route stops advertising a one-year immutable response and instead revalidates cheaply with an ETag built from the source mtime, width and format, so a replaced photo is picked up after the one-day freshness window plus up to seven days of background revalidation, without exposing a version in the URL. A small script prunes cache files by age, with an `--all` purge; hot files regenerate on the next request.

**Tech Stack:** Express 5, `sharp` (already present), `node --test`.

**Spec:** the risk write-up in this conversation and `docs/superpowers/plans/2026-12-04-thumbnails.md`.

## Global Constraints

- No new dependency.
- `Cache-Control` becomes `public, max-age=86400, stale-while-revalidate=604800`; `Vary: Origin, Accept` stays.
- ETag is `"<mtimeMs>-<width>-<format>-<size>"`; a matching `If-None-Match` returns 304 with no body and the same headers.
- Cleanup defaults to 30 days and never follows symlinks or leaves the `.thumbs` directory.
- Hot cache entries may be pruned and will regenerate; that is acceptable and documented.

## Phase 1: Revalidation instead of immutable

**Files:** `server/routes/api/image.js`, `server/config/image/thumbnails.js`, `server/test/thumbnails.test.js`, `docs/API.md`, `README.md`

- [ ] Failing tests: response carries the new `Cache-Control`; a second request with the returned `ETag` in `If-None-Match` answers 304 with no body; a stale ETag answers 200 with bytes.
- [ ] Implement: after the cache file exists, stat it for size, build the ETag from source mtime, width, format and size, compare with `If-None-Match` (comma list, `W/` prefix tolerated), respond 304 or 200 with the header.
- [ ] Update docs: one-day freshness plus up to seven days of background revalidation; the replacement shows on the first load after that check; no URL version needed.
- [ ] Verify: container rebuild, request a thumb twice with the ETag, see 200 then 304; replace the source, see a new ETag and new bytes.
- [ ] Commit `fix(images): revalidate thumbnails instead of caching them for a year`.

## Phase 2: Cache pruning

**Files:** create `server/config/image/cache_cleanup.js`, `server/scripts/cleanup-thumbs.mjs`, `server/test/thumb_cache_cleanup.test.js`; modify `README.md`, `docs/KNOWN_ISSUES.md`

- [ ] Failing test for a pure selector: given file stats and a cutoff, it returns only cache files (`.webp`/`.jpg`) older than the cutoff, and never a directory.
- [ ] Script: `node scripts/cleanup-thumbs.mjs [--days=30] [--all] [--dry-run]`, prints files and bytes removed; refuses a target outside `server/public/.thumbs`.
- [ ] Docs: how to run it, that hot entries regenerate, and a suggested cadence (monthly or before a backup).
- [ ] Verify in the container: seed a few thumbs, run with `--days=0 --dry-run` and see them listed, then `--all` and see the folder empty and thumbs regenerate on the next request.
- [ ] Commit `feat(images): add a thumbnail cache pruner`.

## Final verification

- [ ] `cd server && npm test`; `cd web_ui && npx vitest run`; `cd flutter_web_dev && flutter test`
- [ ] Live: `/dishes` still loads thumbs after a purge; 304 revalidation observed in the network log
- [ ] Whole-branch review, then merge
