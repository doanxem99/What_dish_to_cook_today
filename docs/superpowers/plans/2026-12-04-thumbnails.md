# Thumbnail pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop shipping 900 px JPEGs into 48–320 px slots by serving cached, correctly sized thumbnails, for catalog photos and user uploads alike, without a migration.

**Architecture:** One server route accepts a stored image path and a target width, resolves the path inside `server/public` (existing `file_action.resolveInside`), resizes with `sharp` on first request, writes the result under `server/public/.thumbs/`, and serves it with a long cache header. Catalogue and uploads both go through it. Clients build thumbnail URLs from the path they already have, with `srcset` for 1x/2x; the original stays the fallback when the route fails.

**Tech Stack:** Express 5, `sharp` (new dependency, prebuilt binaries for `node:22-bookworm-slim`), Vue 3, Flutter 3.50, `node --test`.

**Spec:** the live review findings (agent-b/agent-d reports) and the deferred gap in `docs/superpowers/plans/2026-12-04-live-review-fixes.md`.

## Global Constraints

- `sharp` is the only new dependency, server-side only.
- A request path resolves inside `server/public` only; traversal is a 400, never a 500.
- Widths allowed: 160, 320, 480, 640, 960. Anything else is a 400.
- Thumbnails keep the source aspect ratio, never upscale beyond the source, and are WebP quality 78 with a JPEG fallback when the client does not accept WebP.
- Cache header: `public, max-age=31536000, immutable`; cache files keyed by path + width + format.
- Clients never guess a thumbnail URL for an image they were not given; the helper takes the stored path.
- If the route fails, the original image URL is still used.

## Review Focus

- A crafted path (`../`, absolute, `public/gallery/../..`, URL-encoded traversal, backslashes) must not escape `server/public`, and must not crash the server.
- Concurrent requests for the same thumb must produce one resize, not a write race or a corrupted file.
- A corrupt or non-image upload must return 4xx and leave no cache file.
- The client must degrade: a broken thumbnail endpoint shows the original, not a broken image.
- Cache growth must be bounded and documented; deletes of originals leave orphan thumbs that the cache key cannot serve.

---

## Phase 1: Server thumbnail route

**Files:**
- Modify: `server/package.json` (add `sharp`)
- Create: `server/config/image/thumbnails.js` (resolve, resize, cache, single-flight)
- Create: `server/routes/api/image.js` (router)
- Modify: `server/app.js` (mount `/api/image`)
- Test: `server/test/thumbnails.test.js` (new)

**Interfaces:**
- Produces: `GET /api/image/thumb?path=<stored path>&w=<width>` returning the image bytes, `Content-Type` correct, cache header set; 400 for a bad path/width, 404 when the original is missing, 422 when the source is not a decodable image.
- Produces: `thumbnailPath(serverRoot, storedPath, width, format)` and `renderThumbnail(...)` in `server/config/image/thumbnails.js`, pure enough to unit test against a temp directory.

- [ ] **Step 1:** Write failing tests: allowed widths, bad width 400, traversal attempts 400, missing source 404, non-image 422, cache hit does not call sharp twice (spy on the module), concurrent calls share one render.
- [ ] **Step 2:** Implement the module and route with `sharp` (`.rotate()` to honour EXIF, `.resize({ width, withoutEnlargement: true })`, `.webp({ quality: 78 })`), single-flight map keyed by `path|width|format`, atomic write (`tmp` + rename), and cleanup of the temp file on failure.
- [ ] **Step 3:** Mount the router; confirm static `/public` still serves originals.
- [ ] **Step 4:** Verify in the container: `docker compose up -d --build server`, then request one 320 and one 480 thumb for a catalog dish, check bytes, content type and `cache-control`; request the same URL twice and confirm the second is served from disk without resizing (log line).
- [ ] **Step 5:** Commit `feat(images): serve cached thumbnails from one route`.

## Phase 2: Vue uses thumbnails

**Files:**
- Modify: `web_ui/src/assets/js/server_info.js` (thumbnail URL helper)
- Modify: `web_ui/src/views/dishes_view.vue` (list 48 px, grid 144 px tall), `web_ui/src/components/cuisine_rail.vue` (96 px), `web_ui/src/views/home_view.vue` (popular and dish-of-day thumbnails), `web_ui/src/views/ingredient_detail_view.vue` if it shows a small photo
- Test: `web_ui/src/assets/js/server_info.test.js` or the existing helper test file

**Interfaces:**
- Consumes: Phase 1.
- Produces: `serverInfo.getThumb(path, width)` and a `srcset` pair (160/320 for list, 320/640 for grid and rails).

- [ ] **Step 1:** Failing test for the helper: a stored path yields `<serverUrl>/api/image/thumb?path=<encoded>&w=<width>`; an empty path yields the existing placeholder.
- [ ] **Step 2:** Replace the `src` on each size-appropriate image; keep `src` at 2x for browsers without `srcset` support; keep width/height attributes; keep `loading="lazy"` where it exists.
- [ ] **Step 3:** Measure `/dishes` (list and grid) and `/` with cache disabled, before/after image bytes and requests; targets: `/dishes` under 1 MB initial images, `/` under 1.5 MB.
- [ ] **Step 4:** Commit `perf(ui): request thumbnail sizes instead of full photos`.

## Phase 3: Flutter uses thumbnails

**Files:**
- Modify: `flutter_web_dev/lib/api/api_client.dart` (`thumbUrl`)
- Modify: `flutter_web_dev/lib/widgets/board_image.dart` or call sites in `dishes_screen.dart`, `home_screen.dart`, `dish_detail_screen.dart`, `ingredient_detail_screen.dart`
- Test: `flutter_web_dev/test/api_client_test.dart`

- [ ] **Step 1:** Failing test for `thumbUrl`: builds the query URL with the width; empty path returns empty.
- [ ] **Step 2:** Use it for list and grid cards and rails; detail hero keeps the original.
- [ ] **Step 3:** Rebuild `/flutter` into `server/web`, commit source and bundle.
- [ ] **Step 4:** Commit `perf(flutter): load card thumbnails instead of full photos`.

## Phase 4: Document and verify

**Files:**
- Modify: `docs/API.md` (the new route), `README.md` (one paragraph: cache lives at `server/public/.thumbs`, deleting originals orphans thumbs), `.gitignore` (ignore `server/public/.thumbs/`)
- Modify: `docs/KNOWN_ISSUES.md` (remove the thumbnail gap entry)

- [ ] **Step 1:** Document route, widths, cache location and eviction note.
- [ ] **Step 2:** Full suites: `server npm test`, `web_ui npx vitest run && npm run build`, `flutter test`, `db_seed_tests`.
- [ ] **Step 3:** Live check at 1280 and 390: no broken images, thumbnails load, originals still work when the route is blocked (CDP `Network.setBlockedURLs`).
- [ ] **Step 4:** Commit `docs(images): document the thumbnail route and cache`.

## Final review

- Whole-branch review against the live behaviour; fix wave if a Critical or Important appears; merge.
