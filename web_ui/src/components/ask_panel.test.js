import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { citationHref, dishIdFromPost, dishIdFromRoute, dishPostIdFromRoute, parseSseBuffer, parseSseChunk, validateMessageInput } from './ask_format.js'
import AskPanel from './ask_panel.vue'

const catalogueDir = path.resolve(process.cwd(), '../server/public/i18n')
const read = lang => JSON.parse(fs.readFileSync(path.join(catalogueDir, `${lang}.json`), 'utf8'))

describe('ask assistant format and i18n parity', () => {
  it('has every ask.*, dish.cooked*, profile.ai*, and admin.ai.* key in both EN and VI', () => {
    const en = read('en')
    const vi = read('vi')
    const required = [
      'nav.ask',
      'ask.title',
      'ask.privacyNotice',
      'ask.ui.answerOnly',
      'ask.ui.answerAct',
      'ask.ui.permissionHint',
      'ask.ui.allow',
      'ask.ui.notNow',
      'ask.ui.denied',
      'ask.placeholder',
      'ask.send',
      'ask.stop',
      'ask.stopped',
      'ask.signInPrompt',
      'ask.quotaReached',
      'ask.disabled',
      'ask.providerDown',
      'ask.embedFallback',
      'ask.applyIngredients',
      'ask.openDraft',
      'dish.cookAction',
      'dish.cookedToday',
      'profile.aiTitle',
      'profile.aiUsage',
      'profile.historyTitle',
      'profile.historyEmpty',
      'profile.clearHistory',
      'profile.deleteConversation',
      'admin.ai.rebuildIndex',
      'admin.ai.dailyLimit',
      'admin.ai.userDisabled'
    ]
    for (const key of required) {
      expect(en[key], `missing EN ${key}`).toBeTruthy()
      expect(vi[key], `missing VI ${key}`).toBeTruthy()
      expect(vi[key]).not.toBe(en[key])
    }
  })

  it('parses SSE frames and keeps incomplete trailing chunks in remainder', () => {
    const raw = 'event: token\ndata: {"text":"Phở "}\n\nevent: done\ndata: {"ok":true}\n\nevent: token\ndata: {"tex'
    const { events, remainder } = parseSseBuffer(raw)
    expect(events).toEqual([
      { event: 'token', data: { text: 'Phở ' } },
      { event: 'done', data: { ok: true } }
    ])
    expect(remainder).toBe('event: token\ndata: {"tex')
    expect(parseSseChunk).toBe(parseSseBuffer)
  })

  it('parses CRLF frames and ignores a malformed payload without losing the next event', () => {
    const raw = 'event: tool\r\ndata: {"name":"search_dishes"}\r\n\r\nevent: token\r\ndata: not-json\r\n\r\n'
    const { events, remainder } = parseSseBuffer(raw)
    expect(events).toEqual([
      { event: 'tool', data: { name: 'search_dishes' } },
      { event: 'token', data: 'not-json' }
    ])
    expect(remainder).toBe('')
  })

  it('builds citation links only from validated tool ids and bounds message input to 1..2000 chars', () => {
    expect(citationHref({ target_type: 'dish', id: '64b000000000000000000001' })).toBe('/dish_detail?dish_id=64b000000000000000000001')
    expect(citationHref({ target_type: 'ingredient', id: '64b000000000000000000002' })).toBe('/ingredient_detail?ingredient_id=64b000000000000000000002')
    expect(citationHref({ target_type: 'dish', id: 'javascript:alert(1)' })).toBe('')
    expect(citationHref({ target_type: 'doc', id: '64b000000000000000000001' })).toBe('')
    expect(validateMessageInput('   ')).toBe(false)
    expect(validateMessageInput('What can I cook?')).toBe(true)
    expect(validateMessageInput('x'.repeat(2000))).toBe(true)
    expect(validateMessageInput('x'.repeat(2001))).toBe(false)
  })

  it('maps the stored capability to two visible modes', () => {
    expect(AskPanel.computed.uiMode.call({ capability: 'read_only' })).toBe('answer')
    expect(AskPanel.computed.uiMode.call({ capability: 'prepare' })).toBe('answer')
    expect(AskPanel.computed.uiMode.call({ capability: 'act_freely' })).toBe('act')
  })

  it('does not auto-apply a gated pantry card', () => {
    const assistant = { actions: [] }
    const ctx = { applyIngredients: vi.fn() }
    AskPanel.methods.addAction.call(ctx, assistant, {
      type: 'select_ingredients',
      apply: true,
      needsPermission: true,
      items: []
    })
    expect(ctx.applyIngredients).not.toHaveBeenCalled()
    expect(assistant.actions[0].applied).toBe(false)
  })

  it('denies a gated action without applying it and notes the answer', () => {
    const action = { type: 'select_ingredients', items: [], needsPermission: true }
    const message = { actions: [action] }
    const ctx = { pantry: { setItems: vi.fn() } }

    AskPanel.methods.denyAction.call(ctx, message, action)

    expect(ctx.pantry.setItems).not.toHaveBeenCalled()
    expect(action.dismissed).toBe(true)
    expect(message.denied).toBe(true)
  })

  it('allows a gated pantry card through the normal apply path', () => {
    const action = { type: 'select_ingredients', items: [], needsPermission: true }
    const ctx = { applyIngredients: vi.fn(), pantry: { setItems: vi.fn() } }

    AskPanel.methods.allowAction.call(ctx, { actions: [action] }, action)

    expect(ctx.applyIngredients).toHaveBeenCalledWith(action)
  })

  it('opens Dishes after a pantry fill when the message asked for dish ideas', () => {
    const ctx = { pantry: { setItems: vi.fn() }, closePanel: vi.fn(), $router: { push: vi.fn() } }

    AskPanel.methods.applyIngredients.call(ctx, { type: 'select_ingredients', items: [], openDishes: true })

    expect(ctx.pantry.setItems).toHaveBeenCalled()
    expect(ctx.closePanel).toHaveBeenCalled()
    expect(ctx.$router.push).toHaveBeenCalledWith({ path: '/dishes' })
  })

  it('stays on the page for a board-only pantry fill', () => {
    const ctx = { pantry: { setItems: vi.fn() }, closePanel: vi.fn(), $router: { push: vi.fn() } }

    AskPanel.methods.applyIngredients.call(ctx, { type: 'select_ingredients', items: [] })

    expect(ctx.pantry.setItems).toHaveBeenCalled()
    expect(ctx.closePanel).not.toHaveBeenCalled()
    expect(ctx.$router.push).not.toHaveBeenCalled()
  })

  it('takes the open dish id only from a dish detail page', () => {
    const id = '64b000000000000000000001'
    expect(dishIdFromRoute({ path: '/dish_detail', query: { dish_id: id } })).toBe(id)
    expect(dishIdFromRoute({ path: '/dish_detail', query: { dish_post_id: id } })).toBe('')
    expect(dishIdFromRoute({ path: '/dish_detail', query: { dish_id: 'javascript:alert(1)' } })).toBe('')
    expect(dishIdFromRoute({ path: '/dishes', query: { dish_id: id } })).toBe('')
    expect(dishIdFromRoute(null)).toBe('')
  })

  it('takes the dish id from the cook route and the post id from a post page', () => {
    const id = '64b000000000000000000001'
    expect(dishIdFromRoute({ path: `/cook/${id}`, params: { dishId: id } })).toBe(id)
    expect(dishIdFromRoute({ path: '/cook/not-an-id', params: { dishId: 'not-an-id' } })).toBe('')
    expect(dishPostIdFromRoute({ path: '/dish_detail', query: { dish_post_id: id } })).toBe(id)
    expect(dishPostIdFromRoute({ path: '/dish_detail', query: { dish_id: id } })).toBe('')
    expect(dishPostIdFromRoute({ path: '/dish_detail', query: { dish_post_id: 'javascript:alert(1)' } })).toBe('')
    expect(dishPostIdFromRoute({ path: `/cook/${id}`, params: { dishId: id } })).toBe('')
    expect(dishPostIdFromRoute(null)).toBe('')
  })

  it('resolves a post answer to its parent dish id and refuses anything else', () => {
    const id = '64b000000000000000000001'
    expect(dishIdFromPost({ status: 0, data: { _id: 'p1', dish_id: id } })).toBe(id)
    expect(dishIdFromPost({ dish_id: id })).toBe(id)
    expect(dishIdFromPost({ data: { dish_id: 'unused' } })).toBe('')
    expect(dishIdFromPost({ data: { dish_id: 'javascript:alert(1)' } })).toBe('')
    expect(dishIdFromPost({ data: null })).toBe('')
    expect(dishIdFromPost(null)).toBe('')
  })

  it('prefers the dish the page already loaded over a post lookup', () => {
    const dish = '64b000000000000000000002'
    const post = '64b000000000000000000001'
    const context = {
      $route: { path: '/dish_detail', query: { dish_post_id: post } },
      openDishId: '',
      postDishId: '',
      postDishIdFor: ''
    }

    expect(AskPanel.computed.dishId.call(context)).toBe('')
    context.openDishId = dish
    expect(AskPanel.computed.dishId.call(context)).toBe(dish)

    context.$route = { path: `/cook/${dish}`, params: { dishId: dish } }
    context.openDishId = ''
    expect(AskPanel.computed.dishId.call(context)).toBe(dish)

    //A fallback resolved for another post must not leak onto this page.
    context.$route = { path: '/dish_detail', query: { dish_post_id: post } }
    context.postDishId = dish
    context.postDishIdFor = '64b000000000000000000009'
    expect(AskPanel.computed.dishId.call(context)).toBe('')
    context.postDishIdFor = post
    expect(AskPanel.computed.dishId.call(context)).toBe(dish)
  })

  it('closes on Escape with focus on the body, which releases the scroll lock', () => {
    const closePanel = vi.fn()
    const escape = { key: 'Escape', preventDefault: vi.fn() }
    AskPanel.methods.onEscape.call({ closePanel }, escape)
    expect(escape.preventDefault).toHaveBeenCalled()
    expect(closePanel).toHaveBeenCalled()

    const other = { key: 'Enter', preventDefault: vi.fn() }
    AskPanel.methods.onEscape.call({ closePanel }, other)
    expect(other.preventDefault).not.toHaveBeenCalled()
    expect(closePanel).toHaveBeenCalledTimes(1)
  })

  it('hands the draft to the editor through the query', () => {
    const push = vi.fn()
    const closePanel = vi.fn()
    const action = {
      prefill: {
        name: 'Garlic tofu noodles',
        ingredients: [{ id: 'i1', name: 'Tofu' }, { id: 'i2', name: 'Garlic' }]
      }
    }

    AskPanel.methods.openDraft.call({ closePanel, $router: { push } }, action)

    expect(closePanel).toHaveBeenCalled()
    expect(push).toHaveBeenCalledWith({
      path: '/dish_edit',
      query: { prefill_name: 'Garlic tofu noodles', prefill_ingredients: 'i1-i2' }
    })
    expect(action.applied).toBe(true)
  })
})
