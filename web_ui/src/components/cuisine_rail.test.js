import { describe, expect, test } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import CuisineRail from './cuisine_rail.vue'

const rows = [1, 2, 3, 4].map(number => ({ id: `d${number}`, name: `Dish ${number}`, profile_image: '' }))

const renderRail = async props => {
    const app = createSSRApp(CuisineRail, { cuisine: 'thai', count: 10, rows, ...props })
    //The real link comes from the router installed in main.js; an anchor keeps this test router-free
    app.component('router-link', {
        props: ['to'],
        render() {
            const to = typeof this.to === 'string' ? { path: this.to, query: {} } : this.to
            const query = new URLSearchParams(to.query || {}).toString()
            return h('a', { href: query ? `${to.path}?${query}` : to.path }, this.$slots.default ? this.$slots.default() : [])
        }
    })
    return renderToString(app)
}

describe('cuisine rail', () => {
    test('shows three dishes, the count and a link to the filtered board', async () => {
        const html = await renderRail()

        expect(html).toContain('dishes.cuisineThai')
        expect(html).toContain('Dish 1')
        expect(html).toContain('Dish 3')
        expect(html).not.toContain('Dish 4')
        expect(html).toContain('home.dishCount')
        expect(html).toContain('href="/dishes?cuisine=thai"')
    })

    test('keeps the rail usable before the stats arrive', async () => {
        const html = await renderRail({ count: null })

        expect(html).not.toContain('home.dishCount')
        expect(html).toContain('Dish 1')
    })

    test('says so when a cuisine has no dish yet', async () => {
        const html = await renderRail({ rows: [] })

        expect(html).toContain('common.emptyTitle')
        expect(html).not.toContain('rail-card')
    })
})
