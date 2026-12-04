<script>
import { useI18n } from '../i18n'
import serverInfo from '../assets/js/server_info.js'

const CUISINE_LABELS = {
  vietnamese: 'dishes.cuisineVietnamese',
  chinese: 'dishes.cuisineChinese',
  thai: 'dishes.cuisineThai',
  korean: 'dishes.cuisineKorean',
  japanese: 'dishes.cuisineJapanese'
}

export default {
  name: 'cuisine_rail',
  props: {
    cuisine: { type: String, required: true },
    count: { type: Number, default: null },
    rows: { type: Array, default: () => [] },
    state: { type: String, default: 'ready' }
  },
  emits: ['retry'],
  computed: {
    t() { return useI18n().t },
    locale() { return useI18n().locale.value },
    label() { return this.t(CUISINE_LABELS[this.cuisine] || this.cuisine) },
    titleId() { return `rail-${this.cuisine}` },
    visible() { return this.rows.slice(0, 3) },
    seeAll() { return { path: '/dishes', query: { cuisine: this.cuisine } } }
  },
  methods: {
    localName(row) {
      return (this.locale === 'vi' && row.name_vi) ? row.name_vi : row.name
    },
    image(path) { return serverInfo.getImage(path, 'dish') },
    thumb(path, width) { return serverInfo.getThumb(path, width) },
    thumbSrcSet(path, width) { return serverInfo.getThumbSrcSet(path, width) },
    //A blocked or failed thumb keeps the rail usable by falling back to the stored photo once.
    thumbError(event, path) {
      const img = event.target
      if (img.dataset.fallback) return
      img.dataset.fallback = '1'
      img.removeAttribute('srcset')
      img.removeAttribute('sizes')
      img.src = this.image(path)
    }
  }
}
</script>

<template>
  <section class="ruled p-4" :aria-labelledby="titleId">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h3 :id="titleId" class="font-bold" style="font-size: 18px">{{ label }}</h3>
      <span v-if="count !== null" class="eyebrow">{{ t('home.dishCount', { n: count }) }}</span>
      <router-link class="btn text-xs" :to="seeAll">{{ t('home.browseSeeAll') }}</router-link>
    </div>

    <p v-if="state === 'loading'" class="state" aria-live="polite">{{ t('common.loadingDishes') }}</p>
    <div v-else-if="state === 'error'" class="state" role="alert">
      <p>{{ t('common.railError') }}</p>
      <button class="btn mt-2 text-xs" type="button" @click="$emit('retry')">{{ t('common.retry') }}</button>
    </div>
    <ul v-else-if="visible.length" class="rail-row mt-3">
      <li v-for="row in visible" :key="row.id" class="rail-item">
        <router-link class="rail-card" :to="{ path: '/dish_detail', query: { dish_id: row.id } }">
          <img v-if="row.profile_image" class="rail-image" :src="thumb(row.profile_image, 640)" :srcset="thumbSrcSet(row.profile_image, 320)" sizes="(min-width: 1024px) 341px, (min-width: 640px) 45vw, 140px" alt="" loading="lazy" decoding="async" width="140" height="96" @error="thumbError($event, row.profile_image)" />
          <span class="rail-name">{{ localName(row) }}</span>
        </router-link>
      </li>
    </ul>
    <p v-else class="state">{{ t('common.emptyTitle') }}</p>
  </section>
</template>

<style scoped>
.rail-row {
  display: flex;
  gap: 12px;
  list-style: none;
  margin: 0;
  padding: 0 0 2px;
  overflow-x: auto;
}
.rail-item { flex: 1 1 140px; min-width: 140px; }
.rail-card {
  display: block;
  border: 1px solid var(--board-line);
  border-radius: var(--radius);
  overflow: hidden;
}
.rail-card:hover { border-color: var(--board-line-strong); }
.rail-image { display: block; width: 100%; height: 96px; object-fit: cover; }
.rail-name {
  display: block;
  padding: 8px;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
