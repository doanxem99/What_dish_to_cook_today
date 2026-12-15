# Assistant pantry action navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Navigate to Dishes after an assistant pantry fill only when the message also asked for dish suggestions; a board-only request stays on the page.

**Architecture:** The server tags the `select_ingredients` action with `openDishes` when the user's sentence asks to suggest, find or choose dishes. The panel's `applyIngredients` navigates to `/dishes` and closes the panel only when that flag is true.

**Tech Stack:** Node 22, node:test, Vue 3, vitest.

**Spec:** User decision, 2026-12-15: match the Find dishes button when suggestions were asked for; "add them to my board" alone must not leave the page.

## Global Constraints

- English and Vietnamese phrasing both count.
- Navigation happens for both Answer only (after Allow) and Answer and act (auto-apply).
- A board-only fill keeps the current route and the panel behavior unchanged.
- No new endpoint or action type.

## Review Focus

- "I have eggs, rice and scallion. Add them to my board and suggest dishes." opens `/dishes`.
- "I have eggs, rice and scallion. Add them to my board." stays on Home.
- A draft or dish-open action is never affected by this flag.

---

### Task 1: Tag the action with the suggestion intent

**Files:**
- Modify: `server/config/ai/intent.js` (export `wantsDishes(message)`)
- Modify: `server/config/ai/chat.js` (set `openDishes` on `select_ingredients` actions)
- Test: `server/test/ai_intent.test.js`, `server/test/ai_chat.test.js`

**Interfaces:**
- `wantsDishes(message: string): boolean` checks suggestion phrases in both languages (`suggest`, `recommend`, `find dishes`, `find a dish`, `what can i cook`, `what should i cook`, `what to cook`, `gợi ý`, `tìm món`, `nấu gì`, `ăn gì`, `món gì`).
- Action payload: `{ type: 'select_ingredients', ..., openDishes: boolean }`.

- [ ] **Step 1: Write failing tests** for `wantsDishes` returning true on both example sentences with suggestions and false on "I have eggs, rice and scallion. Add them to my board."
- [ ] **Step 2:** Run `cd server && node --test test/ai_intent.test.js` and see it fail.
- [ ] **Step 3:** Implement; also add `openDishes: wantsDishes(message)` to every `select_ingredients` action just before the `done` event.
- [ ] **Step 4:** Run `cd server && npm test`.

### Task 2: Navigate in the panel

**Files:**
- Modify: `web_ui/src/components/ask_panel.vue`
- Test: `web_ui/src/components/ask_panel.test.js`

- [ ] **Step 1: Write failing tests**: `applyIngredients` with `openDishes: true` calls `closePanel` and `$router.push({ path: '/dishes' })`; without it, neither is called.
- [ ] **Step 2:** Run `cd web_ui && npx vitest run src/components/ask_panel.test.js`.
- [ ] **Step 3:** Implement in `applyIngredients`; route only when the router exists.
- [ ] **Step 4:** Run the web suite and build, then check both sentences in the browser.
