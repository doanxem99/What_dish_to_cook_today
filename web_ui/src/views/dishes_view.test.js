import { describe, expect, it, vi } from 'vitest'

vi.mock('../api', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }) } }))
vi.mock('../api/ai', () => ({ aiApi: { recordEvent: vi.fn() } }))
vi.mock('../i18n', () => ({ useI18n: () => ({ t: key => key, locale: { value: 'en' } }) }))
vi.mock('../assets/store/pantry_store', () => ({ usePantryStore: () => ({ items: [], ids: [], remove: vi.fn(), toggle: vi.fn() }) }))
vi.mock('../assets/store/auth_store', () => ({ useAuthStore: () => ({ isLogin: false }) }))

import DishesView from './dishes_view.vue'

function view(query) {
  return {
    $route: { path: '/dishes', query },
    $router: { push: vi.fn() },
    query: query.q || '',
    filters: { cuisine: query.cuisine || null, sort: query.sort || 'match' },
    t: key => key
  }
}

describe('dishes view keyword empty state', () => {
  it('clears only the keyword and keeps the chosen filters', () => {    const context = view({ q: 'pho', cuisine: 'thai', sort: 'name', photo: '1' })

    DishesView.methods.clearSearch.call(context)

    expect(context.$router.push).toHaveBeenCalledWith({
      path: '/dishes',
      query: { cuisine: 'thai', sort: 'name', photo: '1' }
    })
  })

  it('keeps the pantry out of the URL: no keyword change reloads the selection', () => {
    const context = view({ q: 'pho', max_time: '30' })

    DishesView.methods.clearSearch.call(context)

    expect(context.$router.push).toHaveBeenCalledWith({
      path: '/dishes',
      query: { max_time: '30' }
    })
  })
})

describe('dishes view thumbnail fallback', () => {
  it('drops srcset and loads the stored photo when a thumb fails once', () => {
    const img = {
      dataset: {},
      src: 'http://localhost:3000/api/image/thumb?path=public%2Fgallery%2Fa.jpg&w=160',
      removeAttribute: vi.fn()
    }
    const context = { image: path => `http://localhost:3000/${path}` }

    DishesView.methods.thumbError.call(context, { target: img }, 'public/gallery/a.jpg')
    DishesView.methods.thumbError.call(context, { target: img }, 'public/gallery/a.jpg')

    expect(img.removeAttribute.mock.calls).toEqual([['srcset'], ['sizes']])
    expect(img.src).toBe('http://localhost:3000/public/gallery/a.jpg')
  })
})
