<script>
import { api } from '../api'
import { useI18n } from '../i18n'
import CuisineRail from '../components/cuisine_rail.vue'
import { CUISINES } from '../assets/js/dish_filter_state.js'

export default {
  components: { CuisineRail },
  data() {
    return { stats: null, statsError: false, rails: {}, railState: {} }
  },
  computed: {
    t() { return useI18n().t },
    cuisines() { return CUISINES }
  },
  mounted() {
    this.loadStats()
    this.loadRails()
  },
  methods: {
    cuisineCount(value) {
      if (!this.stats || !Array.isArray(this.stats.cuisines)) return null
      const row = this.stats.cuisines.find(entry => entry.cuisine === value)
      return row ? row.count : 0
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
    }
  }
}
</script>

<template>
  <section class="board py-6">
    <h1 class="board-title">{{ t('cuisines.title') }}</h1>
    <p class="board-sub measure">{{ t('cuisines.subtitle') }}</p>

    <p v-if="statsError" class="state mt-4" role="status">
      {{ t('common.countsUnavailable') }}
      <button class="btn text-xs" type="button" @click="loadStats">{{ t('common.retry') }}</button>
    </p>

    <div class="mt-4 grid grid-cols-1 gap-4">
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
</template>
