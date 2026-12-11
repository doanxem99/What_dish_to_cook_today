# Assistant modes and permission flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the mode chip, allow longer answers, and replace the capability dropdown with two modes above the input plus a permission card for actions in Answer only.

**Architecture:** The server keeps three capabilities. `read_only` now exposes the action tools so the model can propose a pantry fill, a dish open or a draft; every action result carries `needsPermission` unless the capability is `act_freely`. The web client shows two buttons, Answer only (`read_only`) and Answer and act (`act_freely`), renders a permission card for gated actions, and records a denial note in the transcript.

**Tech Stack:** Node 22, Express, node:test, Vue 3, Pinia, vitest.

**Spec:** Approved in chat on 2026-12-11: delete the mode chip; raise the answer cap; two modes above the input; denied action is announced in the response.

## Global Constraints

- Server capability values stay `read_only`, `prepare`, `act_freely`. No new enum value.
- No second model call on deny. The denial note is UI copy.
- Any action that writes stays reversible: pantry selection, opening a dish, prefilling a draft.
- i18n keys must exist in both `server/public/i18n/en.json` and `server/public/i18n/vi.json`.
- Existing API envelope shapes stay unchanged.

## Review Focus

- Answer only must never fill the pantry without a click.
- Answer and act must apply a pantry fill immediately, as chosen.
- A stored `prepare` capability must not auto-apply after the UI drops that choice.
- A denied action must leave the transcript saying nothing was changed.
- A reload of the panel must keep the chosen mode.

---

### Task 1: Let read-only propose actions, and lengthen answers

**Files:**
- Modify: `server/config/ai/tools.js:80-84`, `:305-345`
- Modify: `server/config/ai/chat.js:79-83`, `:100`
- Test: `server/test/ai_tools.test.js:33-45`
- Test: `server/test/ai_chat.test.js`

**Interfaces:**
- Consumes: `toolDefinitionsFor(capability)`, `executeTool(name, args, { capability })`, `buildSystemPrompt({ capability })`.
- Produces: action results carry `clientAction.needsPermission` (boolean); `read_only` allows all six tools.

- [ ] **Step 1: Write the failing tests**

In `server/test/ai_tools.test.js`, change the expected read-only list to all six names, and add:

```js
const ro = await tools.executeTool('select_ingredients', { names: ['Egg'] }, { capability: 'read_only' });
assert.strictEqual(ro.clientAction.apply, false);
assert.strictEqual(ro.clientAction.needsPermission, true);

const free = await tools.executeTool('select_ingredients', { names: ['Egg'] }, { capability: 'act_freely' });
assert.strictEqual(free.clientAction.apply, true);
assert.strictEqual(free.clientAction.needsPermission, false);
```

In `server/test/ai_chat.test.js`, add a test on `chat.buildSystemPrompt`:

```js
test('read-only prompt announces proposed actions and allows a longer answer', () => {
    const prompt = chat.buildSystemPrompt({ mode: 'cook', capability: 'read_only' });
    assert.match(prompt, /cook must allow/i);
    assert.match(prompt, /eight short sentences/i);
    const free = chat.buildSystemPrompt({ mode: 'cook', capability: 'act_freely' });
    assert.doesNotMatch(free, /cook must allow/i);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd server && node --test test/ai_tools.test.js test/ai_chat.test.js`
Expected: FAIL on the read-only list, the missing `needsPermission`, and the prompt phrases.

- [ ] **Step 3: Implement the server change**

`tools.js`: `read_only` lists all six tools. In `selectIngredients`, add `needsPermission: capability !== 'act_freely'`. In `openDish` and `startDraft`, accept the capability argument and set the same flag on `clientAction`.

`chat.js` prompt: replace the read-only rule with `You may offer to fill the pantry, open a dish or prefill a dish draft, but the cook must allow each action; say what you would do.` Replace the length line with `Answer in at most eight short sentences. Use a numbered list only for cooking steps; no other markdown, no links in the text.`

- [ ] **Step 4: Run the server suite**

Run: `cd server && npm test`
Expected: PASS, 401+ tests.

- [ ] **Step 5: Commit**

```bash
git add server/config/ai/tools.js server/config/ai/chat.js server/test/ai_tools.test.js server/test/ai_chat.test.js
git commit -m "feat(ai): propose gated actions in read-only mode and allow longer answers"
```

### Task 2: Two modes above the input, permission cards, denial note

**Files:**
- Modify: `web_ui/src/components/ask_panel.vue`
- Modify: `web_ui/src/components/ask_format.js` (remove `modeChip` if unused)
- Modify: `server/public/i18n/en.json`, `server/public/i18n/vi.json`
- Test: `web_ui/src/components/ask_panel.test.js`

**Interfaces:**
- Consumes: `action.needsPermission`, `action.type`, `applyIngredients`, `openDish`, `openDraft`.
- Produces: computed `uiMode` (`'answer'` or `'act'`), method `setUiMode(mode)`, method `allowAction(message, action)`, method `denyAction(message, action)`.

- [ ] **Step 1: Write the failing client tests**

```js
it('maps the stored capability to two visible modes', () => {
  expect(AskPanel.computed.uiMode.call({ capability: 'read_only' })).toBe('answer');
  expect(AskPanel.computed.uiMode.call({ capability: 'prepare' })).toBe('answer');
  expect(AskPanel.computed.uiMode.call({ capability: 'act_freely' })).toBe('act');
});

it('denies an action without applying it and notes the response', () => {
  const message = { actions: [{ type: 'select_ingredients', items: [], needsPermission: true }] };
  const ctx = { pantry: { setItems: vi.fn() }, lastDenied: null };
  AskPanel.methods.denyAction.call(ctx, message, message.actions[0]);
  expect(ctx.pantry.setItems).not.toHaveBeenCalled();
  expect(message.actions[0].dismissed).toBe(true);
  expect(message.denied).toBe(true);
});

it('does not auto-apply a gated pantry card', () => {
  const apply = vi.fn();
  const assistant = { actions: [] };
  const ctx = { applyIngredients: apply };
  AskPanel.methods.addAction.call(ctx, assistant, { type: 'select_ingredients', apply: true, needsPermission: true, items: [] });
  expect(apply).not.toHaveBeenCalled();
  expect(assistant.actions[0].applied).toBe(false);
});
```

Remove the old `modeChip` test block.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd web_ui && npx vitest run src/components/ask_panel.test.js`
Expected: FAIL; `uiMode`, `denyAction` undefined, `addAction` applies the gated card.

- [ ] **Step 3: Implement the panel**

- Delete the goal chip block and the `toggleGoal`/`changeGoal` methods, the `modes`, `goal`, `goalOpen` fields, and the `modeChip`/`ASK_MODES` imports.
- Add computed `uiMode`; add `setUiMode(mode)` that calls `aiApi.setCapability(mode === 'act' ? 'act_freely' : 'read_only')` and rolls back on error.
- Render two buttons above the textarea, `.ask-mode` with `aria-pressed`, labels `ask.ui.answerOnly` and `ask.ui.answerAct`.
- In `addAction`, auto-apply only when `next.apply === true && next.needsPermission !== true`.
- Render a permission hint and two buttons for `action.needsPermission && !action.applied && !action.dismissed`: `ask.ui.allow` and `ask.ui.notNow`. Allow calls `allowAction`, which dispatches by type (`select_ingredients` → `applyIngredients`, `start_draft` → `openDraft`, `open_dish` → `openDish`). Not now calls `denyAction`.
- `denyAction`: set `action.dismissed = true` and `message.denied = true`. Render `ask.ui.denied` under the message when `message.denied`.
- i18n keys in both catalogs: `ask.ui.answerOnly`, `ask.ui.answerAct`, `ask.ui.permissionHint`, `ask.ui.allow`, `ask.ui.notNow`, `ask.ui.denied`. Delete `ask.mode.*`, `ask.capabilityLabel`, and `ask.capability.*` from both catalogs when nothing reads them.

- [ ] **Step 4: Run the web suite**

Run: `cd web_ui && npx vitest run`
Expected: PASS.

- [ ] **Step 5: Build and commit**

```bash
cd web_ui && npm run build && cd ..
git add web_ui/src server/public/i18n server/web_ui
git commit -m "feat(ai): two assistant modes above the input with a permission card"
```

### Task 3: Verify in the browser

- [ ] **Step 1: Rebuild and open the app**

Run: `docker compose up -d --build server`, open `http://localhost:3000`, sign in as `demo_a`.

- [ ] **Step 2: Check the five cases**

1. No mode chip under the ASSISTANT label.
2. Two mode buttons above the input; Answer only is selected for a `read_only` user.
3. Ask "I have eggs, rice and scallion, add them to my board" in Answer only: a permission card appears, the board does not change until Allow.
4. Press Not now: the card is dismissed and the note says nothing was changed.
5. Switch to Answer and act, ask again: the board fills without a click.

- [ ] **Step 3: Paste the evidence**

Record the observed result for each case in `docs/impl/2026-12-11-assistant-demo-beats.md` or a new impl file.
