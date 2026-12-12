<template>
  <section v-if="visible" class="for-you ruled p-4 mt-4" aria-labelledby="for-you-title">
    <div class="flex items-baseline justify-between gap-2">
      <h2 id="for-you-title" class="eyebrow">{{ t('forYou.title') }}</h2>
      <span class="for-you-note">{{ t('forYou.note') }}</span>
    </div>
    <ul class="for-you-list mt-2">
      <li v-for="row in rows" :key="row.dish_id" class="for-you-row">
        <router-link class="for-you-link" :to="{ path: '/dish_detail', query: { dish_id: row.dish_id } }">
          {{ localName(row) }}
        </router-link>
        <span class="for-you-delta">{{ deltaText(row) }}</span>
        <span v-if="otherReasons(row).length" class="for-you-reasons">
          <span v-for="reason in otherReasons(row)" :key="reason" class="chip text-xs">{{ reasonLabel(reason) }}</span>
        </span>
      </li>
    </ul>
  </section>
</template>

<script>
import api from '../api'
import { useI18n } from '../i18n'
import { useAuthStore } from '../assets/store/auth_store'
import { usePantryStore } from '../assets/store/pantry_store'

export default {
  name: 'for_you_strip',
  data() {
    return { rows: [], loading: false, timer: null }
  },
  computed: {
    t() { return useI18n().t },
    locale() { return useI18n().locale.value },
    auth() { return useAuthStore() },
    pantry() { return usePantryStore() },
    visible() {
      return this.auth.isLogin && this.rows.length > 0
    },
    //A reason carried by every row is context, not a per-row fact; it would just repeat.
    sharedReasons() {
      const lists = this.rows.map(row => this.reasonsOf(row))
      if (lists.length === 0) return []
      return lists[0].filter(reason => lists.every(list => list.includes(reason)))
    }
  },
  watch: {
    'pantry.total'() { this.queue() },
    'auth.isLogin'() { this.queue() }
  },
  mounted() {
    this.queue()
  },
  beforeUnmount() {
    if (this.timer) clearTimeout(this.timer)
  },
  methods: {
    localName(row) {
      return this.locale === 'vi' && row.name_vi ? row.name_vi : row.name
    },
    reasonLabel(reason) {
      return this.t(`forYou.reason.${reason}`)
    },
    //The pantry match is the card's whole premise, so the per-row chip is gone; the delta tells
    //the cook what is still missing instead.
    reasonsOf(row) {
      return (Array.isArray(row.reasons) ? row.reasons : []).filter(reason => reason !== 'matches_pantry')
    },
    otherReasons(row) {
      return this.reasonsOf(row).filter(reason => !this.sharedReasons.includes(reason))
    },
    deltaLabel(row) {
      const missing = Array.isArray(row.missing) ? row.missing : []
      const names = missing
        .map(item => (this.locale === 'vi' ? item.name_vi || item.name : item.name || item.name_vi))
        .filter(Boolean)
      if (names.length === 0) return { key: 'forYou.ready', params: {} }
      const shown = names.slice(0, 2).join(', ')
      const extra = names.length - 2
      return { key: 'forYou.needs', params: { items: extra > 0 ? `${shown} +${extra}` : shown } }
    },
    deltaText(row) {
      const label = this.deltaLabel(row)
      return this.t(label.key, label.params)
    },
    queue() {
      if (this.timer) clearTimeout(this.timer)
      this.timer = setTimeout(this.load, 200)
    },
    async load() {
      if (!this.auth.isLogin || this.pantry.total === 0) {
        this.rows = []
        return
      }
      this.loading = true
      try {
        const ids = this.pantry.ids.join(',')
        const payload = await api.get(`/api/dish/suggestions?ingredients=${encodeURIComponent(ids)}&limit=3`)
        this.rows = Array.isArray(payload && payload.rows) ? payload.rows : []
      } catch (error) {
        this.rows = []
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.for-you { background: var(--board-raised); }
.for-you-note { font-size: 12px; color: var(--board-dim); }
.for-you-list { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.for-you-row { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; }
.for-you-link { font-weight: 600; }
.for-you-link:hover { text-decoration: underline; }
.for-you-delta { font-size: 12px; color: var(--board-dim); }
.for-you-reasons { display: inline-flex; flex-wrap: wrap; gap: 4px; }
</style>
