import { describe, expect, it, vi } from 'vitest'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../i18n', () => ({ useI18n: () => ({ t: key => key, locale: { value: 'en' } }) }))
vi.mock('../assets/store/auth_store', () => ({ useAuthStore: () => ({ isLogin: true }) }))

import CookView from './cook_view.vue'

function event(key, target) {
  return { key, target, preventDefault: vi.fn() }
}

function context(overrides = {}) {
  return {
    running: false,
    remaining: 600,
    previous: vi.fn(),
    next: vi.fn(),
    start: vi.fn(),
    pause: vi.fn(),
    ...overrides
  }
}

describe('cook walkthrough keyboard', () => {
  it('leaves Space to a focused button instead of starting the timer', () => {
    const target = { tagName: 'BUTTON', closest: () => ({ tagName: 'BUTTON' }) }
    const space = event(' ', target)
    const ctx = context()

    CookView.methods.onKey.call(ctx, space)

    expect(space.preventDefault).not.toHaveBeenCalled()
    expect(ctx.start).not.toHaveBeenCalled()
    expect(ctx.pause).not.toHaveBeenCalled()
  })

  it('leaves arrow keys to a focused link or inside a contenteditable', () => {
    const link = { tagName: 'A', closest: () => ({ tagName: 'A' }) }
    const editable = { tagName: 'SPAN', closest: selector => (selector.includes('[contenteditable]') ? {} : null) }

    for (const target of [link, editable]) {
      const key = event('ArrowRight', target)
      const ctx = context()
      CookView.methods.onKey.call(ctx, key)
      expect(key.preventDefault).not.toHaveBeenCalled()
      expect(ctx.next).not.toHaveBeenCalled()
    }
  })

  it('keeps timer control when the step panel has focus', () => {
    const target = { tagName: 'ARTICLE', closest: () => null }
    const space = event(' ', target)
    const ctx = context()

    CookView.methods.onKey.call(ctx, space)

    expect(space.preventDefault).toHaveBeenCalled()
    expect(ctx.start).toHaveBeenCalled()
  })

  it('still steps the walkthrough with an arrow key outside a control', () => {
    const target = { tagName: 'ARTICLE', closest: () => null }
    const key = event('ArrowRight', target)
    const ctx = context()

    CookView.methods.onKey.call(ctx, key)

    expect(key.preventDefault).toHaveBeenCalled()
    expect(ctx.next).toHaveBeenCalled()
  })

  it('tolerates a target without closest, such as the document', () => {
    const space = event(' ', { tagName: 'BODY' })
    const ctx = context()

    CookView.methods.onKey.call(ctx, space)

    expect(ctx.start).toHaveBeenCalled()
  })
})
