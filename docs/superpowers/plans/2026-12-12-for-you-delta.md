# For you tonight - ingredient delta Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the repeated "uses what you have" chip with the real ingredient delta for each suggested dish.

**Architecture:** The suggestions route returns match count, total count and the missing ingredient names it already resolves nothing about today. The strip renders the delta as plain muted text, keeps the non-pantry reason chips, and gives the dish link a visible hover state.

**Tech Stack:** Node 22, Express, Mongoose, node:test, Vue 3, vitest.

**Spec:** Chat, 2026-12-12: the delta version was chosen over the header-only fix.

## Global Constraints

- No new endpoint; extend the existing `/api/dish/suggestions` rows.
- Missing names must be resolved in one query for all rows, not one query per dish.
- The card stays hidden when the pantry is empty or the user is signed out.
- Strings exist in both `server/public/i18n/en.json` and `vi.json`.

## Review Focus

- A dish whose ingredients all sit in the pantry shows no "needs" text.
- A dish needing many items lists at most two names plus a count.
- Vietnamese locale shows Vietnamese ingredient names.
- History and popularity chips still show when they apply.

---

### Task 1: Return the ingredient delta from suggestions

**Files:**
- Modify: `server/routes/api/dish_suggestions.js`
- Test: `server/test/dish_suggestions.test.js`

**Interfaces:**
- Produces row fields: `match_count` (number), `total_count` (number), `missing` (array of `{ name, name_vi }`).

- [ ] **Step 1: Write the failing test**

In `server/test/dish_suggestions.test.js`, add a case that creates a dish with three ingredients, a pantry of one, and asserts:

```js
assert.strictEqual(row.match_count, 1);
assert.strictEqual(row.total_count, 3);
assert.deepStrictEqual(row.missing.map(item => item.name).sort(), ['Oil', 'Salt']);
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd server && node --test test/dish_suggestions.test.js`
Expected: FAIL, `match_count` undefined.

- [ ] **Step 3: Implement**

Keep `missing_ids` on each candidate, collect every missing id across candidates after the loop, fetch those ingredients in one `collections.Ingredient.find` with `name name_vi`, then map rows to `missing` objects and add `match_count` and `total_count`.

- [ ] **Step 4: Run the server suite**

Run: `cd server && npm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/routes/api/dish_suggestions.js server/test/dish_suggestions.test.js
git commit -m "feat(suggestions): return the missing ingredients for each dish"
```

### Task 2: Render the delta and quiet the card

**Files:**
- Modify: `web_ui/src/components/for_you_strip.vue`
- Modify: `server/public/i18n/en.json`, `vi.json`
- Test: `web_ui/src/components/for_you_strip.test.js` (create)

**Interfaces:**
- Consumes: `match_count`, `total_count`, `missing`.
- Produces: method `deltaLabel(row)` returning `{ key, params }`.

- [ ] **Step 1: Write the failing test**

```js
import ForYouStrip from './for_you_strip.vue'

const ctx = { t: key => key, locale: 'en' }
it('says ready when nothing is missing', () => {
  const out = ForYouStrip.methods.deltaLabel.call(ctx, { match_count: 3, total_count: 3, missing: [] })
  expect(out.key).toBe('forYou.ready')
})
it('lists at most two missing names and counts the rest', () => {
  const out = ForYouStrip.methods.deltaLabel.call(ctx, { match_count: 1, total_count: 4, missing: [{ name: 'Salt', name_vi: 'Muối' }, { name: 'Oil', name_vi: 'Dầu' }, { name: 'Sugar', name_vi: 'Đường' }] })
  expect(out.key).toBe('forYou.needs')
  expect(out.params.items).toBe('Salt, Oil +1')
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `cd web_ui && npx vitest run src/components/for_you_strip.test.js`
Expected: FAIL, `deltaLabel` undefined.

- [ ] **Step 3: Implement**

- `deltaLabel(row)`: names from `missing`, localized by `locale`; join the first two with `, `; append ` +N` for the rest; `forYou.ready` when the list is empty.
- Template: render the delta as `<span class="for-you-delta">`; keep only non-`matches_pantry` reason chips; add the locale name choice.
- CSS: `.for-you-link:hover { text-decoration: underline; }`; reasons chips stay but the pantry reason disappears; delta is muted, not bordered.
- i18n: `forYou.ready` ("All ingredients ready" / "Đủ nguyên liệu"), `forYou.needs` ("needs {items}" / "cần {items}"). Remove `forYou.reason.matches_pantry` from both files.

- [ ] **Step 4: Run the web suite and build**

Run: `cd web_ui && npx vitest run && npm run build`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add web_ui/src/components/for_you_strip.vue web_ui/src/components/for_you_strip.test.js server/public/i18n server/web_ui
git commit -m "feat(ui): show what each suggestion still needs"
```

### Task 3: Verify in the browser

- [ ] **Step 1:** With demo_a and three pantry items, confirm the three rows show different deltas, no repeated "uses what you have", and the dish name underlines on hover.
- [ ] **Step 2:** Switch to VI and confirm ingredient names follow the locale.
