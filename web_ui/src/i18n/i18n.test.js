import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTranslator } from './index.js'

const catalogs = {
    en: { 'home.title': 'Cook from what you already have', 'nav.home': 'Home' },
    vi: { 'home.title': 'Nấu từ những gì bạn đã có' }
}

function translator(locale) {
    return createTranslator(language => catalogs[language], () => locale)
}

describe('translator', () => {
    it('uses the active language', () => {
        expect(translator('vi')('home.title')).toBe('Nấu từ những gì bạn đã có')
    })

    it('falls back to English when the key is missing in the active language', () => {
        expect(translator('vi')('nav.home')).toBe('Home')
    })

    it('falls back to the key when no language has it', () => {
        expect(translator('vi')('missing.key')).toBe('missing.key')
    })

    it('replaces named parameters', () => {
        const t = createTranslator(() => ({ 'dishes.resultsFor': 'Results for “{q}”' }), () => 'en')
        expect(t('dishes.resultsFor', { q: 'bò' })).toBe('Results for “bò”')
    })
})

describe('catalogue loading', () => {
    beforeEach(() => {
        vi.resetModules()
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('shares one request between callers while a language load is in flight', async () => {
        let settle
        const pending = new Promise(resolve => { settle = resolve })
        const fetchMock = vi.fn(() => pending)
        vi.stubGlobal('fetch', fetchMock)
        const { loadCatalog } = await import('./index.js')

        const first = loadCatalog('en')
        const second = loadCatalog('en')
        settle({ ok: true, json: async () => ({ 'home.title': 'Hello' }) })

        const [a, b] = await Promise.all([first, second])
        expect(fetchMock).toHaveBeenCalledTimes(1)
        expect(a).toEqual({ 'home.title': 'Hello' })
        expect(b).toBe(a)
    })

    it('does not fetch a catalogue that already arrived', async () => {
        const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ 'home.title': 'Hello' }) })
        vi.stubGlobal('fetch', fetchMock)
        const { loadCatalog } = await import('./index.js')

        await loadCatalog('en')
        await loadCatalog('en')

        expect(fetchMock).toHaveBeenCalledTimes(1)
    })
})
