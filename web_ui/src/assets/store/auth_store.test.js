import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import Cookie from 'js-cookie'
import { useAuthStore } from './auth_store.js'

const state = vi.hoisted(() => ({
    stored: JSON.stringify({ id: 'u1', username: 'cook', roles: ['user'], mustChange: false }),
    session: null,
    meResponse: null,
    meError: null,
    signinResponse: null,
    meCalls: 0
}))

vi.mock('js-cookie', () => ({
    default: {
        get: (name) => name === 'session' ? state.session : state.stored,
        set: vi.fn(),
        remove: vi.fn()
    }
}))

vi.mock('../js/auth_server_action.js', () => ({
    default: {
        me: async () => {
            state.meCalls += 1
            if (state.meError) {
                throw state.meError
            }
            return state.meResponse
        },
        signin: async () => state.signinResponse,
        signup: vi.fn(),
        signout: vi.fn()
    }
}))

describe('auth store hydration', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        state.meCalls = 0
        state.meError = null
        state.session = null
        Cookie.set.mockClear()
        Cookie.remove.mockClear()
        state.meResponse = {
            data: {
                user: { id: 'u1', username: 'cook', roles: ['user', 'editor'] },
                must_change_password: false
            }
        }
        state.signinResponse = {
            data: {
                user: { id: 'u1', username: 'cook' },
                roles: ['user'],
                must_change_password: false
            }
        }
    })

    it('replaces a stored account with the server payload on every boot', async () => {
        const store = useAuthStore()

        await store.hydrate()

        expect(state.meCalls).toBe(1)
        expect(store.user.roles).toEqual(['user', 'editor'])
        expect(Cookie.set).toHaveBeenCalledWith('user', JSON.stringify(store.user), { expires: 1 })
    })

    it('keeps the stored account when /me stalls or fails', async () => {
        state.meError = new Error('timeout of 4000ms exceeded')
        const store = useAuthStore()

        await expect(store.hydrate()).resolves.toBeUndefined()

        expect(state.meCalls).toBe(1)
        expect(store.user.roles).toEqual(['user'])
        expect(store.isLogin).toBe(true)
        expect(Cookie.set).not.toHaveBeenCalled()
    })

    it('restores a cookie-only session from /me when only the marker and token survive', async () => {
        state.session = '1'
        const store = useAuthStore()
        store.user = null
        store.isLogin = false

        await store.hydrate()

        expect(state.meCalls).toBe(1)
        expect(store.user.id).toBe('u1')
        expect(store.user.username).toBe('cook')
        expect(store.user.roles).toEqual(['user', 'editor'])
        expect(store.isLogin).toBe(true)
        expect(Cookie.set).toHaveBeenCalledWith('user', JSON.stringify(store.user), { expires: 1 })
        expect(Cookie.set).toHaveBeenCalledWith('session', '1', { expires: 1 })
    })

    it('sign-in writes both cookies with a one-day expiry', async () => {
        const store = useAuthStore()

        await expect(store.signIn({ username: 'cook', password: 'demo1234' })).resolves.toBe(true)

        expect(Cookie.set).toHaveBeenCalledWith('user', JSON.stringify(store.user), { expires: 1 })
        expect(Cookie.set).toHaveBeenCalledWith('session', '1', { expires: 1 })
    })

    it('makes no request for a guest with no marker', async () => {
        const store = useAuthStore()
        store.user = null
        store.isLogin = false

        await store.hydrate()

        expect(state.meCalls).toBe(0)
        expect(store.isLogin).toBe(false)
    })

    it('clears both cookies when the marker is stale and /me answers 401', async () => {
        state.session = '1'
        state.meError = { response: { status: 401 } }
        const store = useAuthStore()
        store.user = null
        store.isLogin = false

        await store.hydrate()

        expect(state.meCalls).toBe(1)
        expect(store.user).toBeNull()
        expect(store.isLogin).toBe(false)
        expect(Cookie.remove).toHaveBeenCalledWith('user')
        expect(Cookie.remove).toHaveBeenCalledWith('session')
    })
})
