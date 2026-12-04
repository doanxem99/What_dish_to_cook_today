<script>
import { api } from '../api'
import { aiApi, askAvailable, ensureAskAvailable } from '../api/ai'
import { useI18n } from '../i18n'
import { usePantryStore } from '../assets/store/pantry_store'
import { useAuthStore } from '../assets/store/auth_store'
import forYouStrip from '../components/for_you_strip.vue'
import CuisineRail from '../components/cuisine_rail.vue'
import { CUISINES } from '../assets/js/dish_filter_state.js'

const TYPES = ['Food', 'Spice', 'Fruit', 'Other']

export default {
  components: { forYouStrip, CuisineRail },
  data() {
    return {
      q: '',
      found: [],
      catalog: [],
      bestPost: null,
      loadingBest: true,
      searchError: false,
      needIngredient: false,
      searchTimer: null,
      stats: null,
      statsError: false,
      rails: {},
      railState: {},
      popular: []
    }
  },
  computed: {
    t() { return useI18n().t },
    locale() { return useI18n().locale.value },
    pantry() { return usePantryStore() },
    auth() { return useAuthStore() },
    askAvailable() { return askAvailable.value },
    cuisines() { return CUISINES },
    chosen() { return this.pantry.items },
    groups() {
      const source = this.q.trim() ? this.found : this.catalog
      return TYPES
        .map(type => ({
          type,
          label: this.t('ingredients.' + type.toLowerCase()),
          rows: source.filter(item => (item.type || 'Other') === type)
        }))
        .filter(group => group.rows.length > 0)
    },
    noResults() {
      return this.groups.length === 0 && !this.searchError
    }
  },
  mounted() {
    this.loadBest()
    this.loadCatalog()
    this.loadStats()
    this.loadRails()
    this.loadPopular()
    ensureAskAvailable()
  },
  beforeUnmount() {
    clearTimeout(this.searchTimer)
  },
  methods: {
    localName(item) {
      return (this.locale === 'vi' && item.name_vi) ? item.name_vi : item.name
    },
    async loadBest() {
      this.loadingBest = true
      try {
        const response = await api.get('/api/dish/profile/get_best_dish_post')
        this.bestPost = response && response.data ? response.data : null
      } catch (error) {
        this.bestPost = null
      } finally {
        this.loadingBest = false
      }
    },
    async loadCatalog() {
      try {
        const payload = await api.get('/api/ingredient/selection/')
        this.catalog = payload && Array.isArray(payload.data) ? payload.data : []
      } catch (error) {
        this.catalog = []
        this.searchError = true
      }
    },
    async loadStats() {
      this.statsError = false
      try {
        const payload = await api.get('/api/catalog/stats')
        this.stats = payload && payload.data ? payload.data : null
      } catch (error) {
        this.stats = null
        this.statsError = true
      }
    },
    cuisineCount(value) {
      if (!this.stats || !Array.isArray(this.stats.cuisines)) return null
      const row = this.stats.cuisines.find(entry => entry.cuisine === value)
      return row ? row.count : 0
    },
    async loadRail(cuisine) {
      this.railState[cuisine] = 'loading'
      try {
        const payload = await api.get(`/api/dish/selection/?cuisine=${cuisine}&sort=name`)
        this.rails = { ...this.rails, [cuisine]: payload && Array.isArray(payload.data) ? payload.data : [] }
        this.railState[cuisine] = 'ready'
      } catch (error) {
        this.rails = { ...this.rails, [cuisine]: [] }
        this.railState[cuisine] = 'error'
      }
    },
    loadRails() {
      //A rail shows its loading line until its own request settles, so empty never lies.
      this.railState = Object.fromEntries(CUISINES.map(cuisine => [cuisine, 'loading']))
      return Promise.all(CUISINES.map(cuisine => this.loadRail(cuisine)))
    },
    async loadPopular() {
      try {
        //Votes live on the best post; the row is explicitly ranked by them, nothing else
        const payload = await api.get('/api/dish/selection/')
        const rows = payload && Array.isArray(payload.data) ? payload.data : []
        this.popular = rows.slice().sort((a, b) => (b.points || 0) - (a.points || 0)).slice(0, 3)
      } catch (error) {
        this.popular = []
      }
    },
    queueSearch() {
      clearTimeout(this.searchTimer)
      this.searchTimer = setTimeout(() => this.search(), 250)
    },
    async search() {
      this.searchError = false
      const term = this.q.trim()
      if (!term) {
        this.found = []
        return
      }
      try {
        const found = await api.get(`/api/ingredient/search/keyword/${encodeURIComponent(term)}`)
        this.found = Array.isArray(found) ? found : []
      } catch (error) {
        this.found = []
        this.searchError = true
      }
    },
    choose(item) {
      const wasChosen = this.isChosen(item)
      this.pantry.toggle(item)
      if (!wasChosen && this.auth.isLogin) {
        aiApi.recordEvent('ingredient_picked', item.id)
      }
      this.needIngredient = false
    },
    remove(item) {
      this.pantry.remove(item.id)
    },
    clear() {
      this.pantry.clear()
    },
    isChosen(item) {
      return this.pantry.items.some(entry => entry.id === item.id)
    },
    findDishes() {
      if (this.chosen.length === 0) {
        this.needIngredient = true
        return
      }
      this.$router.push({ path: '/dishes' })
    },
    openAsk() {
      window.dispatchEvent(new CustomEvent('ask:open'))
    }
  }
}
</script>

<template>
  <section class="board py-6">
    <h1 class="board-title">{{ t('home.title') }}</h1>
    <p class="board-sub measure">{{ t('home.subtitle') }}</p>

    <forYouStrip />

    <div class="grid gap-4 mt-4 lg:grid-cols-3">
      <div class="lg:col-span-2 ruled p-4">
        <h2 class="eyebrow">{{ t('home.pickerTitle') }}</h2>

        <form class="mt-2" role="search" @submit.prevent="search">
          <label class="sr-only" for="ingredient-search">{{ t('home.pickerTitle') }}</label>
          <input
            id="ingredient-search"
            v-model="q"
            class="input"
            type="search"
            :placeholder="t('home.pickerPlaceholder')"
            @input="queueSearch"
          />
        </form>

        <p v-if="searchError" class="state" role="alert">{{ t('common.errorBody') }}</p>
        <p v-else-if="noResults" class="state">{{ q.trim() ? t('ingredients.empty', { q: q }) : t('common.emptyTitle') }}</p>

        <div v-else class="mt-3 grid gap-3">
          <section v-for="group in groups" :key="group.type" role="group" :aria-label="group.label">
            <h3 class="eyebrow mb-1">{{ group.label }}</h3>
            <div class="flex flex-wrap gap-2">
              <button
                v-for="item in group.rows"
                :key="item.id"
                class="chip"
                :class="{ 'chip-chosen': isChosen(item) }"
                type="button"
                :aria-pressed="isChosen(item)"
                @click="choose(item)"
              >{{ isChosen(item) ? '−' : '+' }} {{ localName(item) }}</button>
            </div>
          </section>
        </div>

        <div class="mt-5">
          <div class="flex items-center justify-between gap-2">
            <h2 class="eyebrow">{{ t('home.find') }}</h2>
            <button v-if="chosen.length" class="btn btn-quiet text-xs" type="button" @click="clear">
              {{ t('home.clear') }}
            </button>
          </div>
          <div v-if="chosen.length" class="flex flex-wrap gap-2 mt-2">
            <span v-for="item in chosen" :key="item.id" class="chip">
              {{ localName(item) }}
              <button class="chip-remove" type="button" :aria-label="t('common.delete') + ' ' + localName(item)" @click="remove(item)">×</button>
            </span>
          </div>
          <p v-else class="mt-2 text-sm" style="color: var(--board-dim)">{{ t('home.chosenEmpty') }}</p>
          <div v-if="askAvailable && chosen.length === 0" class="mt-3">
            <p class="text-sm" style="color: var(--board-dim)">{{ t('ask.emptyCtaBody') }}</p>
            <button class="btn mt-2" type="button" @click="openAsk">{{ t('ask.emptyCta') }}</button>
          </div>
          <p v-if="needIngredient" class="mt-2 text-sm" role="alert" style="color: var(--board-danger)">{{ t('home.needOne') }}</p>
          <button class="btn btn-primary mt-3" type="button" @click="findDishes">
            {{ t('home.find') }}
          </button>
          <p v-if="chosen.length" class="eyebrow mt-2">{{ t('home.ready', { n: chosen.length }) }}</p>
        </div>
      </div>

      <aside class="ruled p-4 self-start">
        <h2 class="eyebrow">{{ t('home.dishOfDay') }}</h2>
        <p v-if="loadingBest" class="state" aria-live="polite">{{ t('common.loading') }}</p>
        <div v-else-if="bestPost">
          <p class="board-title mt-2" style="font-size: 20px">
            {{ locale === 'vi' && bestPost.name_vi ? bestPost.name_vi : bestPost.name }}
          </p>
          <p class="board-sub text-sm">
            {{ locale === 'vi' && bestPost.short_detail_vi ? bestPost.short_detail_vi : bestPost.short_detail }}
          </p>
          <router-link
            v-if="bestPost._id"
            class="btn mt-3"
            :to="{ path: '/dish_detail', query: { dish_post_id: bestPost._id } }"
          >{{ t('common.open') }}</router-link>
        </div>
        <p v-else class="state">{{ t('common.emptyTitle') }}</p>
      </aside>
    </div>

    <section class="mt-6" aria-labelledby="browse-title">
      <h2 id="browse-title" class="board-title" style="font-size: 20px">{{ t('home.browseTitle') }}</h2>
      <div class="mt-3 grid grid-cols-1 gap-4">
        <cuisine-rail
          v-for="cuisine in cuisines"
          :key="cuisine"
          :cuisine="cuisine"
          :count="cuisineCount(cuisine)"
          :rows="rails[cuisine] || []"
          :state="railState[cuisine] || 'loading'"
          @retry="loadRail(cuisine)"
        />
      </div>
    </section>

    <section v-if="stats || statsError" class="ruled mt-6 p-4" :aria-label="t('home.statsTitle')">
      <p class="eyebrow">{{ t('home.statsTitle') }}</p>
      <div v-if="stats" class="stats-strip mt-2">
        <div class="stat">
          <span class="stat-number">{{ stats.dishes }}</span>
          <span class="eyebrow">{{ t('home.statsDishes') }}</span>
        </div>
        <div class="stat">
          <span class="stat-number">{{ stats.ingredients }}</span>
          <span class="eyebrow">{{ t('home.statsIngredients') }}</span>
        </div>
        <div class="stat">
          <span class="stat-number">{{ stats.cuisines.length }}</span>
          <span class="eyebrow">{{ t('home.statsCuisines') }}</span>
        </div>
      </div>
      <div v-else class="mt-2 flex flex-wrap items-baseline gap-2" role="status">
        <span class="text-sm" style="color: var(--board-dim)">{{ t('common.countsUnavailable') }}</span>
        <button class="btn text-xs" type="button" @click="loadStats">{{ t('common.retry') }}</button>
      </div>
    </section>

    <section v-if="popular.length" class="mt-6" aria-labelledby="popular-title">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="popular-title" class="board-title" style="font-size: 20px">{{ t('home.popularTitle') }}</h2>
        <span class="eyebrow">{{ t('home.popularNote') }}</span>
      </div>
      <ol class="mt-3 ruled">
        <li v-for="(row, index) in popular" :key="row.id" class="row-line">
          <router-link
            class="flex items-center gap-3 p-3"
            :to="{ path: '/dish_detail', query: { dish_id: row.id } }"
          >
            <span class="match-number">{{ index + 1 }}</span>
            <span class="flex-1 min-w-0">
              <span class="block font-bold truncate">{{ localName(row) }}</span>
              <span class="text-xs" style="color: var(--board-dim)">{{ t('home.votes', { n: row.points || 0 }) }}</span>
            </span>
          </router-link>
        </li>
      </ol>
    </section>

    <section class="mt-6" aria-labelledby="how-title">
      <h2 id="how-title" class="eyebrow">{{ t('home.howTitle') }}</h2>
      <ol class="mt-2 text-sm grid gap-1" style="color: var(--board-dim)">
        <li>1. {{ t('home.how1') }}</li>
        <li>2. {{ t('home.how2') }}</li>
        <li>3. {{ t('home.how3') }}</li>
      </ol>
    </section>

    <div class="mt-6 flex flex-wrap gap-2">
      <router-link class="btn" to="/dishes">{{ t('home.closingBoard') }}</router-link>
      <router-link v-if="auth.isLogin" class="btn" to="/cookbook">{{ t('home.closingCta') }}</router-link>
    </div>
  </section>
</template>

<style scoped>
.stats-strip { display: flex; flex-wrap: wrap; gap: 32px; }
.stat { display: flex; flex-direction: column; gap: 2px; }
.stat-number { font-size: 28px; font-weight: 800; line-height: 1; }
</style>
