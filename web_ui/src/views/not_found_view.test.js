import { describe, expect, test } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import NotFoundView from './not_found_view.vue'

const renderNotFound = async path => {
  const app = createSSRApp(NotFoundView)
  app.config.globalProperties.$route = { path }
  //The real link comes from the router installed in main.js; an anchor keeps this test router-free
  app.component('router-link', {
    props: ['to'],
    render() {
      return h('a', { href: this.to }, this.$slots.default ? this.$slots.default() : [])
    }
  })
  return renderToString(app)
}

describe('not found view', () => {
  test('names the page and offers the home and dish links', async () => {
    const html = await renderNotFound('/nope')

    expect(html).toContain('notFound.title')
    expect(html).toContain('notFound.body')
    expect(html).toContain('href="/"')
    expect(html).toContain('href="/dishes"')
  })

  test('offers the admin overview inside the admin shell', async () => {
    const html = await renderNotFound('/admin/nope')

    expect(html).toContain('href="/admin"')
  })
})
