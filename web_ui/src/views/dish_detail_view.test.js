import { describe, expect, it, vi } from 'vitest'

const listEvents = vi.fn()
const toggleSaved = vi.fn()

vi.mock('../api/ai', () => ({
  aiApi: { listEvents: (...args) => listEvents(...args), toggleSaved: (...args) => toggleSaved(...args) }
}))
vi.mock('../assets/store/auth_store', () => ({ useAuthStore: () => ({ isLogin: true }) }))
vi.mock('../assets/store/pantry_store', () => ({ usePantryStore: () => ({ items: [] }) }))
vi.mock('../i18n', () => ({ useI18n: () => ({ t: key => key, locale: { value: 'en' } }) }))

import DishDetailView from './dish_detail_view.vue'

const dishId = '64b000000000000000000001'

function view() {
  return {
    auth: { isLogin: true },
    dishId,
    saved: false,
    savedBusy: false,
    savedError: false,
    t: key => key
  }
}

describe('dish detail saved state', () => {
  it('starts with the Saved label for a saved dish and pressing it again unsaves', async () => {
    listEvents.mockResolvedValueOnce({ rows: [{ target_id: dishId }], total: 1 })
    toggleSaved.mockResolvedValueOnce(false)
    const context = view()

    await DishDetailView.methods.loadSaved.call(context)
    expect(listEvents).toHaveBeenCalledWith(1, 'dish_saved', dishId)
    expect(DishDetailView.computed.savedLabel.call(context)).toBe('dish.saved')

    await DishDetailView.methods.toggleSave.call(context)
    expect(toggleSaved).toHaveBeenCalledWith(dishId)
    expect(DishDetailView.computed.savedLabel.call(context)).toBe('dish.save')
  })
})

describe('dish detail viewer state', () => {
  it('seeds voted and cooked from the post answer', () => {
    const context = { voted: false, cooked: false }

    DishDetailView.methods.seedViewerState.call(context, { viewer_voted: true, viewer_cooked: true })

    expect(context.voted).toBe(true)
    expect(context.cooked).toBe(true)
  })

  it('keeps the default labels for a guest or a failed read', () => {
    const context = { voted: false, cooked: false }

    DishDetailView.methods.seedViewerState.call(context, { viewer_voted: null, viewer_cooked: null })

    expect(context.voted).toBe(false)
    expect(context.cooked).toBe(false)
  })
})

describe('dish detail ingredient order', () => {
  const ingredient = (id, name) => ({ id, name })

  it('follows the post ingredient_amounts order and keeps unlisted rows at the end in API order', () => {
    const context = {
      post: {
        ingredient_amounts: [
          { ingredient_id: 'b', grams: 100 },
          { ingredient_id: 'a', grams: 50 }
        ]
      },
      ingredients: [ingredient('a', 'A'), ingredient('b', 'B'), ingredient('c', 'C'), ingredient('d', 'D')]
    }

    expect(DishDetailView.computed.orderedIngredients.call(context).map(item => item.id)).toEqual(['b', 'a', 'c', 'd'])
  })

  it('keeps the API order when the post has no amounts', () => {
    const context = { post: { ingredient_amounts: [] }, ingredients: [ingredient('a', 'A'), ingredient('b', 'B')] }

    expect(DishDetailView.computed.orderedIngredients.call(context).map(item => item.id)).toEqual(['a', 'b'])
  })
})
