import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../api', () => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../i18n', () => ({ useI18n: () => ({ t: key => key, locale: { value: 'en' } }) }))

import { api } from '../api'
import DishEdit from './dish_edit_view.vue'

const rows = [
  { id: 'i1', name: 'Tofu', name_vi: '' },
  { id: 'i2', name: 'Garlic', name_vi: '' }
]

function context(query = {}) {
  return {
    $route: { query: { prefill_name: 'Garlic tofu noodles', ...query } },
    model: { name: '', ingredients: [], grams: { stale: 1 } },
    t: key => key
  }
}

describe('dish editor draft prefill', () => {
  beforeEach(() => {
    api.get.mockReset()
    api.get.mockResolvedValue(rows)
  })

  it('fills ingredients from the draft query', async () => {
    const ctx = context({ prefill_ingredients: 'i1-i2' })

    await DishEdit.methods.applyPrefill.call(ctx)

    expect(api.get).toHaveBeenCalledWith('/api/ingredient/search/ids/i1-i2')
    expect(ctx.model.name).toBe('Garlic tofu noodles')
    expect(ctx.model.ingredients.map(item => item.id)).toEqual(['i1', 'i2'])
    expect(ctx.model.grams).toEqual({})
  })

  it('keeps the name alone when the query has no ingredients', async () => {
    const ctx = context()

    await DishEdit.methods.applyPrefill.call(ctx)

    expect(api.get).not.toHaveBeenCalled()
    expect(ctx.model.ingredients).toEqual([])
  })
})
