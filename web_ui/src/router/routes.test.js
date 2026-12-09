import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { routes } from './routes.js'

const router = createRouter({ history: createMemoryHistory(), routes })

describe('catch-all routes', () => {
  it('renders the not-found view for an unknown path', () => {
    expect(router.resolve('/nope').name).toBe('not_found')
  })

  it('keeps the admin shell around an unknown admin path', () => {
    const route = router.resolve('/admin/nope')

    expect(route.name).toBe('admin_not_found')
    expect(route.matched.map(record => record.path)).toContain('/admin')
  })

  it('still matches a real page', () => {
    expect(router.resolve('/dishes').name).toBe('dishes')
  })

  it('serves the moderation queue inside the admin shell', () => {
    const route = router.resolve('/admin/reports')

    expect(route.name).toBe('admin_reports')
    expect(route.matched.map(record => record.path)).toContain('/admin')
  })
})
