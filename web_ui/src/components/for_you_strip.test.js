import { describe, expect, it, vi } from 'vitest'

vi.mock('../api', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../i18n', () => ({ useI18n: () => ({ t: key => key, locale: { value: 'en' } }) }))
vi.mock('../assets/store/auth_store', () => ({ useAuthStore: () => ({ isLogin: true }) }))
vi.mock('../assets/store/pantry_store', () => ({ usePantryStore: () => ({ total: 0, ids: [] }) }))

import ForYouStrip from './for_you_strip.vue'

const ctx = (locale = 'en') => ({ t: key => key, locale })

describe('for you tonight ingredient delta', () => {
  it('says the dish is ready when nothing is missing', () => {
    const out = ForYouStrip.methods.deltaLabel.call(ctx(), { match_count: 3, total_count: 3, missing: [] })
    expect(out.key).toBe('forYou.ready')
  })

  it('lists two missing names and counts the rest', () => {
    const out = ForYouStrip.methods.deltaLabel.call(ctx(), {
      match_count: 1,
      total_count: 4,
      missing: [
        { name: 'Salt', name_vi: 'Muối' },
        { name: 'Oil', name_vi: 'Dầu' },
        { name: 'Sugar', name_vi: 'Đường' }
      ]
    })
    expect(out.key).toBe('forYou.needs')
    expect(out.params.items).toBe('Salt, Oil +1')
  })

  it('uses Vietnamese names for the Vietnamese locale', () => {
    const out = ForYouStrip.methods.deltaLabel.call(ctx('vi'), {
      match_count: 1,
      total_count: 2,
      missing: [{ name: 'Salt', name_vi: 'Muối' }]
    })
    expect(out.params.items).toBe('Muối')
  })

  it('drops a reason every row shares instead of repeating it', () => {
    const methods = ForYouStrip.methods
    expect(methods.otherReasons.call({
      sharedReasons: ['picked_before'],
      reasonsOf: methods.reasonsOf
    }, {
      reasons: ['matches_pantry', 'picked_before', 'popular']
    })).toEqual(['popular'])
  })
})
