<script>
import { api } from '../api'
import { useI18n } from '../i18n'
import CuisineRail from '../components/cuisine_rail.vue'
import { CUISINES } from '../assets/js/dish_filter_state.js'

export default {
  components: { CuisineRail },
  data() {
    return { stats: null, rails: {} }
  },
  computed: {
    t() { return useI18n().t },
    cuisines() { return CUISINES }
  },
  mounted() { this.load() },
  methods: {
    cuisineCount(value) {
      if (!this.stats || !Array.isArray(this.stats.cuisines)) return null
      const row = this.stats.cuisines.find(entry => entry.cuisine === value)
      return row ? row.count : 0
    },
    async load() {
      try {
        const payload = await api.get('/api/catalog/stats')
        this.stats = payload && payload.data ? payload.data : null
      } catch (error) {
        this.stats = null
      }
      await Promise.all(CUISINES.map(async cuisine => {
        try {
          const payload = await api.get(`/api/dish/selection/?cuisine=${cuisine}&sort=name`)
          this.rails[cuisine] = payload && Array.isArray(payload.data) ? payload.data : []
        } catch (error) {
          this.rails[cuisine] = []
        }
      }))
    }
  }
}
</script>

<template>
  <section class="board py-6">
    <h1 class="board-title">{{ t('cuisines.title') }}</h1>
    <p class="board-sub measure">{{ t('cuisines.subtitle') }}</p>

    <div class="mt-4 grid grid-cols-1 gap-4">
      <cuisine-rail
        v-for="cuisine in cuisines"
        :key="cuisine"
        :cuisine="cuisine"
        :count="cuisineCount(cuisine)"
        :rows="rails[cuisine] || []"
      />
    </div>
  </section>
</template>
