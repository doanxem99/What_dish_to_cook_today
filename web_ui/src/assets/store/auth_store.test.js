import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import Cookie from 'js-cookie'
import { useAuthStore } from './auth_store.js'

const state = vi.hoisted(() => ({
    stored: JSON.stringify({ id: 'u1', username: 'cook', roles: ['user'], mustChange: false }),
    meResponse: null,
    meError: null,
    meCalls: 0
}))

vi.mock('js-cookie', () => ({
    default: {
        get: () => state.stored,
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
        signin: vi.fn(),
        signup: vi.fn(),
        signout: vi.fn()
    }
}))

describe('auth store hydration', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        state.meCalls = 0
        state.meError = null
        Cookie.set.mockClear()
        state.meResponse = {
            data: {
                user: { id: 'u1', username: 'cook', roles: ['user', 'editor'] },
                must_change_password: false
            }
        }
    })

    it('replaces a stored account with the server payload on every boot', async () => {
        const store = useAuthStore()

        await store.hydrate()

        expect(state.meCalls).toBe(1)
        expect(store.user.roles).toEqual(['user', 'editor'])
        expect(Cookie.set).toHaveBeenCalledWith('user', JSON.stringify(store.user))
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
})
