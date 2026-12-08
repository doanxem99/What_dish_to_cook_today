# Editor role and AI retention Implementation Plan

**Goal:** Give curation an owner, and let a user delete every trace of their AI usage.

**Architecture:** Add an `editor` role seeded beside `user`/`admin`, granted only from `/admin`, and require it (or admin) for the two routes that create shared catalog rows. User posts on existing dishes stay open, so `/homemade` keeps working. For AI, drop the 30-day conversation TTL and add one endpoint that deletes a user's conversation, call metrics, quota rows and chat events, with a confirm dialog on the profile.

**Tech Stack:** Express 5, Mongoose 9, Vue 3, shared i18n, `node --test`.

**Spec:** PRODUCT.md (editor role curates the catalog; ordinary users browse, select, comment, vote) and the decisions in this conversation: admin grants editor in `/admin`; AI history kept until the user deletes it.

## Global Constraints

- New role name is exactly `editor`; `admin` implies editor rights; no other role names change.
- Only admins may grant or revoke `editor`; the actor and target are recorded in `audit_log` as `user.editor`.
- Catalog creation (`create_dish`, `create_ingredient`) requires `editor` or `admin`; post creation on existing dishes and ingredients stays open to any signed-in user, so `/homemade` and "your version" keep working.
- Deleting AI data removes, for the caller only: `ai_conversation`, `ai_call`, `ai_quota`, and `user_event` rows of type `chat_message`. It must not touch cooking history (`dish_cooked`, `dish_viewed`, `ingredient_picked`, `dish_saved`) or votes/comments.
- No new dependency. No new collection.
- New copy in both catalogues with identical placeholders and correct Vietnamese.

## Review Focus

- An ordinary user who could create a dish yesterday now gets 403 from `create_dish`, but must still be able to post their version of an existing dish, comment and vote.
- Admin must not be able to lock themselves out by revoking their own editor rights; admin rights are separate and stay.
- Existing non-admin users who already created catalog rows keep them; no migration deletes data.
- AI deletion is irreversible and must be confirmed; a second click after deletion must succeed (idempotent), not 404.
- The profile AI section must keep working when only some collections had rows.

---

## Phase 1: Editor role

**Files:**
- Modify: `server/config/database/connection.js` (`default_roles`)
- Create: `server/config/admin/require_editor.js`
- Modify: `server/routes/api/dish_profile.js` (`create_dish` chain), `server/routes/api/ingredient_profile.js` (`create_ingredient` chain)
- Modify: `server/routes/api/admin.js` (`POST /users/:id/editor`)
- Modify: `web_ui/src/views/admin/admin_users.vue`, `web_ui/src/components/admin/user_row.vue`, `web_ui/src/api/admin.js`
- Modify: `web_ui/src/views/dishes_view.vue`, `web_ui/src/views/ingredients_view.vue` (hide create buttons for non-editors)
- Modify: i18n catalogues
- Test: `server/test/editor_role.test.js` (new), `server/test/admin_users.test.js` if present

**Interfaces:**
- Produces: `requireEditor` middleware answering 403 `{isSuccess:false, detail:"Editor role required"}`.
- Produces: `POST /api/admin/users/:id/editor` body `{editor: boolean}` → `{row}` with the updated role list; audit `user.editor` with detail `editor granted` / `editor removed`.
- Admin user rows gain `roles` already; the UI renders an Editor toggle beside the Admin one.

- [ ] **Step 1:** Failing tests: seed `editor` in `default_roles`; a plain user gets 403 from `create_dish` and `create_ingredient`; an editor succeeds; an admin succeeds; `create_dish_post` and `create_ingredient_post` still succeed for a plain user; grant/revoke is admin-only and audits.
- [ ] **Step 2:** Add the role and the middleware; wire the two creation routes. Keep every post route untouched.
- [ ] **Step 3:** Admin API and UI: editor toggle per user, confirm dialog, i18n keys `admin.users.editor`, `admin.users.makeEditor`, `admin.users.removeEditor`, notices.
- [ ] **Step 4:** Vue: hide "New dish"/"New ingredient" unless `roles` includes editor or admin; keep the pages usable read-only. Add a short note where the button was: `dishes.editorOnly` / `ingredients.editorOnly`.
- [ ] **Step 5:** Verify live: as demo_a, the create button is absent and the API answers 403; as demo (admin), grant editor to demo_a in `/admin`, reload, the button appears, create succeeds; revoke, button disappears.
- [ ] **Step 6:** Commit `feat(roles): add an editor role and gate catalog creation`.

## Phase 2: AI retention until deleted

**Files:**
- Modify: `server/config/database/connection.js` (drop the `expires_at` TTL index on `ai_conversation`; keep the field or remove it consistently)
- Modify: `server/config/ai/chat.js` (stop setting/refreshing `expires_at`)
- Modify: `server/routes/api/ai.js` (`DELETE /api/ai/data`)
- Modify: `web_ui/src/views/profile_view.vue`, `web_ui/src/api/ai.js`
- Modify: `README.md`, `docs/API.md`, `docs/KNOWN_ISSUES.md`
- Test: `server/test/ai_data_delete.test.js` (new)

**Interfaces:**
- Produces: `DELETE /api/ai/data` → `{status:'ok', deleted:{conversation, calls, quota, chat_events}}`, caller-scoped, idempotent.
- The profile AI section gains "Delete all AI data" with a confirm dialog and a result notice.

- [ ] **Step 1:** Failing tests: the endpoint deletes only the caller's four kinds of rows, leaves cooking history/votes/comments intact, and a second call returns zeros rather than an error.
- [ ] **Step 2:** Implement the endpoint and remove the conversation TTL (drop the index in code; note that an existing deployment needs the index dropped once, or keep `expires_at` but stop relying on it and document the drop).
- [ ] **Step 3:** Profile UI: button, confirm, notice; reuse `profile.deleteConversation` wording style. Add keys `profile.deleteAiData`, `profile.deleteAiDataConfirm`, `profile.aiDataDeleted`.
- [ ] **Step 4:** Docs: retention is "until the user deletes it"; admin usage metrics drop when a user deletes their data.
- [ ] **Step 5:** Verify live: as demo_a, ask one question, delete AI data, confirm conversation gone, quota row gone, chat events gone, cooking history still present.
- [ ] **Step 6:** Commit `feat(ai): keep AI history until the user deletes it`.

## Final verification

- [ ] server, web, Flutter suites; `db_seed_tests`
- [ ] Live pass in a real browser: editor grant/revoke round trip, 403 for a plain user, AI delete round trip
- [ ] Whole-branch review, then merge
