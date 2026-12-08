import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import Cookie from 'js-cookie'
import { useAuthStore } from './auth_store.js'

const state = vi.hoisted(() => ({
    stored: JSON.stringify({ id: 'u1', username: 'cook', roles: ['user'], mustChange: false }),
    meResponse: null,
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
})
