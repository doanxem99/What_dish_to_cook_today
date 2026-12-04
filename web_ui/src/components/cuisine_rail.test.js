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

    test('defers photos below the fold and reserves their space', async () => {
        const html = await renderRail({ rows: rows.map(row => ({ ...row, profile_image: 'public/gallery/a.jpg' })) })

        expect(html).toContain('loading="lazy"')
        expect(html).toContain('decoding="async"')
        expect(html).toContain('width="140"')
        expect(html).toContain('height="96"')
        expect(html).toContain('src="http://localhost:3000/api/image/thumb?path=public%2Fgallery%2Fa.jpg&amp;w=640"')
        expect(html).toContain('srcset="http://localhost:3000/api/image/thumb?path=public%2Fgallery%2Fa.jpg&amp;w=320 320w, http://localhost:3000/api/image/thumb?path=public%2Fgallery%2Fa.jpg&amp;w=640 640w"')
        expect(html).toContain('sizes="(min-width: 1024px) 341px, (min-width: 640px) 45vw, 140px"')
    })

    test('says so when a cuisine has no dish yet', async () => {
        const html = await renderRail({ rows: [] })

        expect(html).toContain('common.emptyTitle')
        expect(html).not.toContain('rail-card')
    })

    test('shows a loading line instead of the empty state while the request runs', async () => {
        const html = await renderRail({ rows: [], state: 'loading' })

        expect(html).toContain('common.loadingDishes')
        expect(html).not.toContain('common.emptyTitle')
    })

    test('shows a short error and a retry control when the request fails', async () => {
        const html = await renderRail({ rows: [], state: 'error' })

        expect(html).toContain('common.railError')
        expect(html).toContain('common.retry')
        expect(html).not.toContain('common.emptyTitle')
    })
})
