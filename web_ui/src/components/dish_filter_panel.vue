<script>
import { useI18n } from '../i18n'
import {
  CUISINES,
  DEFAULT_FILTERS,
  activeFilterCount,
  applyTimeBucket,
  timeBucketOf
} from '../assets/js/dish_filter_state.js'

const CUISINE_LABELS = {
  vietnamese: 'dishes.cuisineVietnamese',
  chinese: 'dishes.cuisineChinese',
  thai: 'dishes.cuisineThai',
  korean: 'dishes.cuisineKorean',
  japanese: 'dishes.cuisineJapanese'
}

const TIME_OPTIONS = [
  ['', 'dishes.timeAny'],
  ['under30', 'dishes.timeUnder30'],
  ['30to60', 'dishes.time30to60'],
  ['over60', 'dishes.timeOver60']
]

const MISSING_OPTIONS = [
  ['', 'dishes.missingAny', null],
  ['0', 'dishes.missingZero', 0],
  ['1', 'dishes.missingOne', 1],
  ['2', 'dishes.missingTwo', 2]
]

const SORT_OPTIONS = [
  ['match', 'dishes.sortMatch'],
  ['name', 'dishes.sortName'],
  ['quickest', 'dishes.sortQuickest']
]

export default {
  props: {
    filters: { type: Object, required: true }
  },
  emits: ['apply', 'reset'],
  data() {
    return { draft: { ...DEFAULT_FILTERS, ...this.filters }, bucket: timeBucketOf(this.filters) }
  },
  computed: {
    t() { return useI18n().t },
    count() { return activeFilterCount(this.filters) },
    cuisines() { return CUISINES },
    timeOptions() { return TIME_OPTIONS },
    missingOptions() { return MISSING_OPTIONS },
    sortOptions() { return SORT_OPTIONS },
    missingValue() {
      return this.draft.missing === null || this.draft.missing === undefined ? '' : String(this.draft.missing)
    }
  },
  watch: {
    filters: { handler() { this.syncDraft() }, deep: true }
  },
  mounted() {
    this.syncDraft()
    document.addEventListener('keydown', this.onEscape)
  },
  beforeUnmount() {
    document.removeEventListener('keydown', this.onEscape)
  },
  methods: {
    cuisineLabel(cuisine) { return this.t(CUISINE_LABELS[cuisine]) },
    onEscape(event) {
      //Escape closes the overlay; the trigger keeps focus reachable through the summary
      if (event.key !== 'Escape' || !this.$refs.panel || !this.$refs.panel.open) return
      this.closePanel()
    },
    closePanel() {
      if (!this.$refs.panel) return
      this.$refs.panel.open = false
      const summary = this.$refs.panel.querySelector('summary')
      if (summary) summary.focus()
    },
    syncDraft() {
      this.draft = { ...DEFAULT_FILTERS, ...this.filters }
      this.bucket = timeBucketOf(this.filters)
    },
    onToggle(event) {
      if (event.target.open) this.syncDraft()
    },
    setBucket(event) {
      this.bucket = event.target.value
      this.draft = applyTimeBucket(this.draft, this.bucket)
    },
    toggleCuisine(cuisine) {
      this.draft = { ...this.draft, cuisine: this.draft.cuisine === cuisine ? null : cuisine }
    },
    setMissing(event) {
      const raw = event.target.value
      this.draft = { ...this.draft, missing: raw === '' ? null : Number(raw) }
    },
    apply() {
      this.$emit('apply', { ...this.draft })
      if (this.$refs.panel) this.$refs.panel.open = false
    },
    reset() {
      this.draft = { ...DEFAULT_FILTERS }
      this.bucket = ''
      this.$emit('reset')
      if (this.$refs.panel) this.$refs.panel.open = false
    }
  }
}
</script>

<template>
  <details ref="panel" @toggle="onToggle">
    <summary
      class="btn inline-flex items-center gap-2 cursor-pointer list-none"
      :aria-label="count ? t('dishes.filtersActive', { count }) : t('dishes.filters')"
    >
      <font-awesome-icon :icon="['fas', 'filter']" aria-hidden="true" />
      <span>{{ t('dishes.filters') }}</span>
      <span
        v-if="count"
        class="rounded-full px-1.5 text-xs font-bold"
        style="background: var(--board-amber); color: var(--board-bg)"
        aria-hidden="true"
      >{{ count }}</span>
    </summary>

    <div
      class="absolute right-0 z-20 mt-2 w-80 max-w-[calc(100vw-2rem)] max-h-[min(32rem,70dvh)] overflow-y-auto overscroll-contain rounded-2xl border p-4 [@media(max-height:760px)]:fixed [@media(max-height:760px)]:top-16 [@media(max-height:760px)]:right-4 [@media(max-height:760px)]:mt-0"
      style="background: var(--board-raised); border-color: var(--board-line)"
    >
      <div class="flex items-center justify-between mb-3">
        <p class="font-bold">{{ t('dishes.filtersTitle') }}</p>
        <button
          type="button"
          class="btn"
          :aria-label="t('common.close')"
          @click="closePanel"
        >{{ t('common.close') }}</button>
      </div>

      <div role="group" :aria-label="t('dishes.cuisine')" class="mb-3">
        <span class="eyebrow">{{ t('dishes.cuisine') }}</span>
        <div class="flex flex-wrap gap-2 mt-1">
          <button
            v-for="cuisine in cuisines"
            :key="cuisine"
            type="button"
            class="chip"
            :class="{ 'chip-chosen': draft.cuisine === cuisine }"
            :aria-pressed="draft.cuisine === cuisine"
            @click="toggleCuisine(cuisine)"
          >{{ cuisineLabel(cuisine) }}</button>
        </div>
      </div>

      <label class="block mb-3">
        <span class="eyebrow">{{ t('dishes.cookTime') }}</span>
        <select id="filter-time" class="input mt-1" :value="bucket" @change="setBucket">
          <option v-for="option in timeOptions" :key="option[0]" :value="option[0]">{{ t(option[1]) }}</option>
        </select>
      </label>

      <label class="flex items-center gap-2 mb-2">
        <input v-model="draft.cookable" type="checkbox" />
        <span>{{ t('dishes.cookable') }}</span>
      </label>
      <label class="flex items-center gap-2 mb-3">
        <input v-model="draft.photo" type="checkbox" />
        <span>{{ t('dishes.hasPhoto') }}</span>
      </label>

      <label class="block mb-3">
        <span class="eyebrow">{{ t('dishes.missing') }}</span>
        <select id="filter-missing" class="input mt-1" :value="missingValue" @change="setMissing">
          <option v-for="option in missingOptions" :key="option[0]" :value="option[0]">{{ t(option[1]) }}</option>
        </select>
      </label>

      <label class="block mb-4">
        <span class="eyebrow">{{ t('dishes.sort') }}</span>
        <select id="filter-sort" v-model="draft.sort" class="input mt-1">
          <option v-for="option in sortOptions" :key="option[0]" :value="option[0]">{{ t(option[1]) }}</option>
        </select>
      </label>

      <div class="flex items-center justify-end gap-2">
        <button class="btn" type="button" @click="reset">{{ t('dishes.reset') }}</button>
        <button class="btn" type="button" @click="apply">{{ t('dishes.apply') }}</button>
      </div>
    </div>
  </details>
</template>
