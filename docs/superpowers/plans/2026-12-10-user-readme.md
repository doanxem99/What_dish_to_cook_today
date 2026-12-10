# User-facing README Implementation Plan

**Goal:** Make `README.md` a page a cook can read: what the app is for, a picture of the home page, and how to use it. Every admin, deployment and maintenance detail moves to `docs/ADMIN.md`.

**Files:**
- `README.md` — rewritten around purpose, screenshot, features, three-step use, quick start, links.
- `docs/ADMIN.md` — new home for the removed sections: admin area, environment, migration, data/backups, demo activity, offline repair kit, developer run instructions.
- `docs/images/home.png` — current home page screenshot, 1280 wide.
- `AGENTS.md` — the "Demo activity" pointer now targets `docs/ADMIN.md`.

**Checks:** every moved section still exists somewhere; internal links resolve; the image path exists; no admin instructions remain in the README; `git grep "README.md"` references still make sense.
