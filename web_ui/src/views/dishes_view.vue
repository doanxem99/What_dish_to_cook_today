<script>
import { api } from '../api'
import { aiApi } from '../api/ai'
import { useI18n } from '../i18n'
import { usePantryStore } from '../assets/store/pantry_store'
import { useAuthStore } from '../assets/store/auth_store'
import serverInfo from '../assets/js/server_info.js'
import DishFilterPanel from '../components/dish_filter_panel.vue'
import { activeFilterCount, parseFilters, refineRows, toQuery } from '../assets/js/dish_filter_state.js'

const VIEW_KEY = 'dishes-view'

export default {
  components: { DishFilterPanel },
  data() {
    return { rows: [], catalog: [], addQuery: '', loading: true, failed: false, view: 'list' }
  },
  computed: {
    t() { return useI18n().t },
    locale() { return useI18n().locale.value },
    pantry() { return usePantryStore() },
    auth() { return useAuthStore() },
    chosen() { return this.pantry.items },
    query() { return this.$route.query.q || '' },
    filters() { return parseFilters(this.$route.query) },
    filterCount() { return activeFilterCount(this.filters) },
    heading() {
      if (this.query) return this.t('dishes.resultsFor', { q: this.query })
      if (this.chosen.length) return this.t('dishes.board')
      return this.t('dishes.title')
    }
  },
  watch: {
    '$route.query'() { this.load() }
  },
  mounted() {
    try {
      const saved = localStorage.getItem(VIEW_KEY)
      if (saved === 'grid' || saved === 'list') this.view = saved
    } catch (error) {
      this.view = 'list'
    }
    this.load()
    this.loadCatalog()
  },
  methods: {
    async loadCatalog() {
      try {
        const payload = await api.get('/api/ingredient/selection/')
        this.catalog = payload && Array.isArray(payload.data) ? payload.data : []
      } catch (error) {
        this.catalog = []
      }
    },
    localName(item) {
      return (this.locale === 'vi' && item.name_vi) ? item.name_vi : item.name
    },
    addOptions() {
      const term = this.addQuery.trim().toLowerCase()
      if (!term) return []
      return this.catalog.filter(item => !this.isChosen(item.id) && this.localName(item).toLowerCase().includes(term)).slice(0, 8)
    },
    missingLine(row) {
      if (!Array.isArray(row.missing)) return ''
      return row.missing.map(item => this.localName(item)).join(', ')
    },
    isChosen(id) { return this.chosen.some(item => item.id === id) },
    addIngredient(item) {
      const wasChosen = this.isChosen(item.id)
      this.pantry.toggle(item)
      if (!wasChosen && this.auth.isLogin) {
        aiApi.recordEvent('ingredient_picked', item.id)
      }
      this.addQuery = ''
      this.load()
    },
    ingredientLine(row) {
      if (!Array.isArray(row.ingredients_detail)) return ''
      return row.ingredients_detail.map(item => this.localName(item)).join(' · ')
    },
    detail(row) {
      return (this.locale === 'vi' && row.short_detail_vi) ? row.short_detail_vi : (row.short_detail || '')
    },
    image(path) { return serverInfo.getImage(path, 'dish') },
    thumb(path, width) { return serverInfo.getThumb(path, width) },
    thumbSrcSet(path, width) { return serverInfo.getThumbSrcSet(path, width) },
    //A blocked or failed thumb keeps the card usable by falling back to the stored photo once.
    //The stored path is the flag, so a new image path can fall back again after a row's photo changes.
    thumbError(event, path) {
      const img = event.target
      if (img.dataset.fallback === path) return
      img.dataset.fallback = path
      img.removeAttribute('srcset')
      img.removeAttribute('sizes')
      img.src = this.image(path)
    },
    setView(view) {
      this.view = view
      try { localStorage.setItem(VIEW_KEY, view) } catch (error) { /* session only */ }
    },
    remove(item) {
      this.pantry.remove(item.id)
      this.load()
    },
    lampClass(row) {
      if (!row.total_ingredients) return 'partial'
      if (row.match_count === row.total_ingredients) return 'ok'
      return row.match_count > 0 ? 'partial' : 'missing'
    },
    async load() {
      this.loading = true
      this.failed = false
      try {
        const params = new URLSearchParams(toQuery(this.filters))
        //Keyword rows do not know the pantry, so cookable and missing need the ids as well
        if (this.query && this.pantry.ids.length) {
          params.set('ingredient_ids', this.pantry.ids.join('-'))
        }
        const suffix = params.toString() ? `?${params}` : ''
        let payload
        if (this.query) {
          payload = await api.get(`/api/dish/search/keyword/${encodeURIComponent(this.query)}${suffix}`)
          this.rows = refineRows(Array.isArray(payload) ? payload : [], this.filters)
        } else if (this.chosen.length) {
          payload = await api.get(`/api/dish/selection/ingredients/${this.pantry.ids.join('-')}${suffix}`)
          const rows = payload && Array.isArray(payload.data) ? payload.data : []
          this.rows = refineRows(rows, this.filters)
        } else {
          payload = await api.get(`/api/dish/selection/${suffix}`)
          const rows = payload && Array.isArray(payload.data) ? payload.data : []
          this.rows = refineRows(rows, this.filters)
        }
      } catch (error) {
        this.rows = []
        this.failed = true
      } finally {
        this.loading = false
      }
    },
    applyFilter(filters) {
      this.$router.push({ path: this.$route.path, query: { ...(this.query ? { q: this.query } : {}), ...toQuery(filters) } })
    },
    resetFilters() {
      this.$router.push({ path: this.$route.path, query: this.query ? { q: this.query } : {} })
    },
    //Clear search keeps the pantry and the chosen filters; only the keyword leaves the URL.
    clearSearch() {
      const query = { ...this.$route.query }
      delete query.q
      this.$router.push({ path: this.$route.path, query })
    },
    openNew() { this.$router.push('/dish_edit') }
  }
}
</script>

<template>
  <section class="board py-6">
    <div class="relative flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 class="board-title">{{ heading }}</h1>
        <p class="board-sub">{{ t('dishes.subtitle') }}</p>
      </div>
      <div class="flex items-center gap-2">
        <dish-filter-panel :filters="filters" @apply="applyFilter" @reset="resetFilters" />
        <div class="view-switch" role="group" :aria-label="t('dishes.view')">
          <button
            class="icon-btn"
            :class="{ 'is-active': view === 'list' }"
            type="button"
            :aria-label="t('dishes.listView')"
            :aria-pressed="view === 'list'"
            :title="t('dishes.listView')"
            @click="setView('list')"
          ><font-awesome-icon :icon="['fas', 'list']" /></button>
          <button
            class="icon-btn"
            :class="{ 'is-active': view === 'grid' }"
            type="button"
            :aria-label="t('dishes.gridView')"
            :aria-pressed="view === 'grid'"
            :title="t('dishes.gridView')"
            @click="setView('grid')"
          ><font-awesome-icon :icon="['fas', 'table-cells']" /></button>
        </div>
        <button v-if="auth.isLogin && auth.isEditor" class="btn" type="button" @click="openNew">
          {{ t('edit.newDish') }}
        </button>
        <p v-else-if="auth.isLogin" class="text-sm" style="color: var(--board-dim)">
          {{ t('dishes.editorOnly') }}
        </p>
      </div>
    </div>

    <div v-if="chosen.length" class="flex flex-wrap items-center gap-2 mt-4">
      <span class="eyebrow">{{ t('home.pickerTitle') }}</span>
      <span v-for="item in chosen" :key="item.id" class="chip">
        {{ localName(item) }}
        <button class="chip-remove" type="button" :aria-label="t('common.delete') + ' ' + localName(item)" @click="remove(item)">×</button>
      </span>
    </div>

    <div class="mt-3">
      <label class="sr-only" for="board-add">Add ingredient</label>
      <input
        id="board-add"
        v-model="addQuery"
        class="input"
        type="search"
        :placeholder="t('home.pickerPlaceholder')"
      />
      <div v-if="addQuery.trim() && addOptions().length" class="flex flex-wrap gap-2 mt-2">
        <button
          v-for="item in addOptions()"
          :key="item.id"
          class="chip"
          type="button"
          @click="addIngredient(item)"
        >+ {{ localName(item) }}</button>
      </div>
    </div>

    <p v-if="loading" class="state" aria-live="polite">{{ t('common.loading') }}</p>
    <div v-else-if="failed" class="state" role="alert">
      <p>{{ t('common.errorTitle') }}</p>
      <p class="text-sm">{{ t('common.errorBody') }}</p>
      <button class="btn mt-3" type="button" @click="load">{{ t('common.retry') }}</button>
    </div>
    <div v-else-if="rows.length === 0" class="state">
      <template v-if="filterCount">
        <p>{{ t('dishes.noFilterMatches') }}</p>
        <button class="btn mt-3" type="button" @click="resetFilters">{{ t('dishes.reset') }}</button>
      </template>
      <template v-else-if="query">
        <p>{{ t('dishes.noMatches', { q: query }) }}</p>
        <button class="btn mt-3" type="button" @click="clearSearch">{{ t('dishes.clearSearch') }}</button>
      </template>
      <p v-else>{{ t('dishes.emptyCatalog') }}</p>
    </div>

    <ul v-else-if="view === 'list'" class="mt-4 ruled">
      <li v-for="row in rows" :key="row.id" class="row-line">
        <router-link
          class="flex items-center gap-2 sm:gap-3 p-2"
          :to="{ path: '/dish_detail', query: { dish_id: row.id } }"
        >
          <span class="lamp" :class="lampClass(row)" aria-hidden="true"></span>
          <span v-if="row.total_ingredients" class="match-number row-match">
            {{ row.match_count }}<span class="text-sm" style="color: var(--board-dim)">/{{ row.total_ingredients }}</span>
          </span>
          <img
            v-if="row.profile_image"
            class="w-11 h-11 sm:w-12 sm:h-12 shrink-0 object-cover rounded"
            :src="thumb(row.profile_image, 320)"
            :srcset="thumbSrcSet(row.profile_image, 160)"
            sizes="(min-width: 640px) 48px, 44px"
            alt=""
            loading="lazy"
            decoding="async"
            width="48"
            height="48"
            @error="thumbError($event, row.profile_image)"
          />
          <span class="flex-1 min-w-0">
            <span class="block font-bold truncate">{{ localName(row) }}</span>
            <span class="hidden sm:block text-xs truncate" style="color: var(--board-dim)">
              {{ locale === 'vi' && row.short_detail_vi ? row.short_detail_vi : row.short_detail }}
            </span>
            <span v-if="ingredientLine(row)" class="block text-xs truncate" style="color: var(--board-dim)">
              {{ ingredientLine(row) }}
            </span>
            <span v-if="missingLine(row)" class="block text-xs truncate" style="color: var(--board-amber)">
              {{ t('dishes.needs', { list: missingLine(row) }) }}
            </span>
          </span>
        </router-link>
      </li>
    </ul>

    <ul v-else class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <li v-for="row in rows" :key="row.id" class="flex">
        <router-link class="ruled flex flex-col w-full overflow-hidden h-[320px] lg:h-[300px]" :to="{ path: '/dish_detail', query: { dish_id: row.id } }">
          <img
            v-if="row.profile_image"
            class="w-full h-36 shrink-0 object-cover"
            :src="thumb(row.profile_image, 960)"
            :srcset="thumbSrcSet(row.profile_image, 480)"
            sizes="(min-width: 1080px) 340px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            alt=""
            loading="lazy"
            decoding="async"
            width="480"
            height="144"
            @error="thumbError($event, row.profile_image)"
          />
          <div class="p-3 flex-1 min-h-0 flex flex-col">
            <div class="flex items-center gap-2 min-w-0">
              <span class="lamp shrink-0" :class="lampClass(row)" aria-hidden="true"></span>
              <span class="font-bold truncate min-w-0">{{ localName(row) }}</span>
            </div>
            <p class="text-xs mt-1 line-clamp-2" :title="detail(row)" style="color: var(--board-dim)">
              {{ detail(row) }}
            </p>
            <span v-if="row.total_ingredients" class="mt-auto self-end text-xs" style="color: var(--board-dim)">
              {{ row.match_count }}/{{ row.total_ingredients }}
            </span>
          </div>
        </router-link>
      </li>
    </ul>
  </section>
</template>
