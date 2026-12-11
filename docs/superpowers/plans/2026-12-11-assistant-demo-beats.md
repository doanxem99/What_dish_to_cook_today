# Assistant demo beats Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the assistant demo show six small capabilities instead of one question, with two intent phrases routed deterministically first.

**Architecture:** Two keyword lines in the rule tier of `intent.js` make short follow-ups reliable, with tests proving each phrase. Then the `07-assistant` take in the demo generator is rewritten as six labeled beats and the video is rejoined.

**Tech Stack:** Node 22, Express, node:test, Playwright recorder, ffmpeg.

**Spec:** This plan implements the assistant-demo storyboard approved on 2026-12-11 (chat), which extends `docs/superpowers/specs/2026-11-19-ai-assistant-design.md`.

## Global Constraints

- Do not change the three modes (`cook`, `walkthrough`, `help`) or the tool set.
- Rules win before the embedder; a rule hit must not call the embedder.
- Recording needs the stack up: `http://localhost:3000/api/health` returns `ok`.
- Demo accounts: `demo` / `demo1234` (admin), `demo_a` / `DemoPass123!` (cook).
- Only the `07-assistant` take changes; every other take and card stays byte-identical.

## Review Focus

- "What do I do next?" typed on a dish page must answer about that dish, not give site help.
- "Draft a dish for X" must show the draft card with a name and ingredients, never save.
- "How do I create my own dish?" must stay help after the new keywords land.
- "What can I cook with chicken and rice?" must stay cook after the new keywords land.
- Pantry Apply must leave the home ingredient list visibly selected when the card is confirmed.

---

### Task 1: Route short coach follow-ups and draft requests

**Files:**
- Modify: `server/config/ai/intent.js:12-37`
- Test: `server/test/ai_intent.test.js`

**Interfaces:**
- Consumes: `inferMode({ message, locale, context, embedFn })` from `server/config/ai/intent.js`.
- Produces: rule hits `{ mode: 'walkthrough', source: 'rules' }` for short coach phrases and `{ mode: 'help', source: 'rules' }` for draft requests.

- [ ] **Step 1: Write the failing tests**

Append to `server/test/ai_intent.test.js`:

```js
test('short coach follow-ups route to walkthrough by rule', async () => {
    const cases = ['What do I do next?', 'Next step please', 'What now?'];
    for (const message of cases) {
        const result = await inferMode({ message, locale: 'en', embedFn: embedDown });
        assert.deepStrictEqual(result, { mode: 'walkthrough', source: 'rules' }, message);
    }
});

test('a draft request routes to help by rule', async () => {
    const result = await inferMode({ message: 'Draft a dish for garlic tofu noodles', locale: 'en', embedFn: embedDown });
    assert.deepStrictEqual(result, { mode: 'help', source: 'rules' });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd server && node --test test/ai_intent.test.js`
Expected: FAIL on both new tests; the coach cases report `help` or `default`, the draft case reports `default`.

- [ ] **Step 3: Add the keywords**

In `server/config/ai/intent.js`, add to `KEYWORDS.walkthrough`:

```js
'what do i do next', 'what do i do', 'next step', 'what now', 'do next',
```

Add to `KEYWORDS.help`:

```js
'draft a dish', 'draft a recipe',
```

- [ ] **Step 4: Run the full server suite**

Run: `cd server && npm test`
Expected: PASS, no regressions in `ai_intent`, `ai_chat`, `ai_tools`.

- [ ] **Step 5: Commit**

```bash
git add server/config/ai/intent.js server/test/ai_intent.test.js
git commit -m "fix(ai): route short coach follow-ups and draft requests by rule"
```

### Task 2: Record six assistant beats and rejoin the video

**Files:**
- Modify: `C:\Windows\Temp\opencode\demo-video\gen-scenarios.mjs` (`07-assistant`)
- Output: `C:\Windows\Temp\opencode\demo-video\out\seg07.mp4`, `what-dish-demo.mp4`

**Interfaces:**
- Consumes: the merged keywords from Task 1, the running stack, `state-user.json`.
- Produces: `out/seg07.mp4` and the rejoined `out/what-dish-demo.mp4`.

- [ ] **Step 1: Rebuild the server image and confirm health**

Run: `docker compose up -d --build server`, then `(Invoke-RestMethod http://localhost:3000/api/health).status`.
Expected: `ok`.

- [ ] **Step 2: Rewrite the `07-assistant` steps as six beats**

Each beat: caption, interaction, result hold.

1. Cook with what you have: `What can I cook with chicken and rice?`, hold on cited answer.
2. Open a citation: click `.ask-panel a.chip[href^="/dish_detail"]`, close panel, hold on dish.
3. Pantry fill: back home, ask `I have eggs, rice and scallion`, click the apply button in `.ask-card`, close panel, hold on the selected list.
4. Coach: open `cook/<best dish id>`, `What do I do next?`, hold on the step answer.
5. Draft: `Draft a dish for garlic tofu noodles`, click the draft card button, hold on the prefilled editor, then close it.
6. Your data: `/profile`, hold on capability select, quota and delete buttons.

- [ ] **Step 3: Record the take**

Run: `node gen-scenarios.mjs; node demo-runner.js scenario-07-assistant.json`
Expected: `out/seg07.mp4` written, no selector timeout.

- [ ] **Step 4: Verify each beat from the take**

Extract one frame per beat with `-pix_fmt yuvj420p` and confirm: cited answer, dish page open, selected ingredients visible, step answer, prefilled editor, profile privacy controls.

- [ ] **Step 5: Rejoin the full video**

Rebuild `list.txt` as `card-00, card-01, seg01, ... card-09, seg09, card-end`, run the concat, and check `ffprobe` for 1280x800, 25 fps and a duration between 3:00 and 3:30.

- [ ] **Step 6: Commit the keyword change branch only**

The video and recorder live outside the repo; only Task 1's commit ships.
