import { describe, expect, it, vi } from 'vitest'
import SigninView from './signin_view.vue'

function view(query = {}) {
  return {
    $route: { query },
    $router: { push: vi.fn() },
    username: 'demo',
    password: 'secret',
    error: '',
    auth: { signIn: vi.fn().mockResolvedValue(true), jumpPage: null },
    nextPath: SigninView.methods.nextPath,
    t: key => key
  }
}

describe('signin view after an expired session', () => {
  it('returns the user to the path carried in next', async () => {
    const context = view({ next: '/cookbook' })

    await SigninView.methods.submit.call(context)

    expect(context.$router.push).toHaveBeenCalledWith('/cookbook')
  })

  it('refuses an external next path', async () => {
    const context = view({ next: '//evil.example' })

    await SigninView.methods.submit.call(context)

    expect(context.$router.push).toHaveBeenCalledWith('/')
  })

  it('shows the expired notice only when next is present', () => {
    expect(SigninView.computed.expired.call(view({ next: '/profile' }))).toBe(true)
    expect(SigninView.computed.expired.call(view({}))).toBe(false)
  })
})
