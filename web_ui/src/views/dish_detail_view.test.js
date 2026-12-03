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
