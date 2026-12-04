import { describe, expect, test, vi } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import DishFilterPanel from './dish_filter_panel.vue'

const renderPanel = async filters => {
    const app = createSSRApp(DishFilterPanel, { filters })
    //The icon component comes from main.js in the real app; a stub keeps this test free of the plugin
    app.component('font-awesome-icon', { props: ['icon'], render: () => h('i') })
    return renderToString(app)
}

describe('dish filter panel', () => {
    test('shows the six controls and the active count', async () => {
        const html = await renderPanel({ cuisine: 'thai', maxTime: 30, cookable: true, missing: null, photo: false, sort: 'match' })

        expect(html).toContain('id="filter-time"')
        expect(html).toContain('id="filter-missing"')
        expect(html).toContain('id="filter-sort"')
        expect(html).toContain('type="checkbox"')
        expect(html).toContain('dishes.cuisineThai')
        expect(html).toContain('dishes.timeOver60')
        expect(html).toContain('dishes.missingTwo')
        expect(html).toContain('>3</span>')
        expect(html).toContain('dishes.filtersActive')
        expect(html).toContain('common.close')
    })

    test('marks the chosen cuisine and keeps the default copy when nothing is active', async () => {
        const active = await renderPanel({ cuisine: 'korean', maxTime: null, cookable: false, missing: null, photo: false, sort: 'match' })
        expect(active).toMatch(/class="chip-chosen chip"/)
        expect(active).toContain('dishes.cuisineKorean')

        const quiet = await renderPanel({ cuisine: null, maxTime: null, cookable: false, missing: null, photo: false, sort: 'match' })
        expect(quiet).not.toContain('chip chip-chosen')
        expect(quiet).not.toContain('dishes.filtersActive')
    })

    test('Escape closes an open panel and returns focus to the trigger', () => {
        const summary = { focus: vi.fn() }
        const context = { $refs: { panel: { open: true, querySelector: () => summary } }, closePanel: DishFilterPanel.methods.closePanel }
        DishFilterPanel.methods.onEscape.call(context, { key: 'Enter' })
        expect(context.$refs.panel.open).toBe(true)
        expect(summary.focus).not.toHaveBeenCalled()

        DishFilterPanel.methods.onEscape.call(context, { key: 'Escape' })
        expect(context.$refs.panel.open).toBe(false)
        expect(summary.focus).toHaveBeenCalled()
    })
})
