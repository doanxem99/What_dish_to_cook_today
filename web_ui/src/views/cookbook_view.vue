<script>
import { aiApi } from '../api/ai'
import { useI18n } from '../i18n'
import { useAuthStore } from '../assets/store/auth_store'
import { eventTargetHref } from '../components/ask_format.js'
import { normaliseCookbook } from '../components/cookbook_rows.js'

export default {
  data() {
    return { saved: [], cooked: [], loading: false, failed: false }
  },
  computed: {
    t() { return useI18n().t },
    locale() { return useI18n().locale.value },
    auth() { return useAuthStore() }
  },
  mounted() {
    if (this.auth.isLogin) this.load()
  },
  methods: {
    dishName(row) {
      if (this.locale === 'vi' && row.target_name_vi) return row.target_name_vi
      return row.target_name || row.target_id
    },
    dishHref(row) { return eventTargetHref(row) },
    async load() {
      this.loading = true
      this.failed = false
      try {
        const [saved, cooked] = await Promise.all([
          aiApi.listEvents(1, 'dish_saved', null, 100),
          aiApi.listEvents(1, 'dish_cooked', null, 100)
        ])
        this.saved = normaliseCookbook(Array.isArray(saved.rows) ? saved.rows : [])
        this.cooked = normaliseCookbook(Array.isArray(cooked.rows) ? cooked.rows : [])
      } catch (error) {
        this.failed = true
      } finally {
        this.loading = false
      }
    }
  }
}
</script>

<template>
  <section class="board py-6">
    <h1 class="board-title">{{ t('cookbook.title') }}</h1>
    <p class="board-sub measure">{{ t('cookbook.subtitle') }}</p>

    <div v-if="!auth.isLogin" class="ruled p-4 mt-4">
      <h2 class="eyebrow">{{ t('cookbook.signInTitle') }}</h2>
      <p class="text-sm mt-2">{{ t('cookbook.signInBody') }}</p>
      <router-link class="btn btn-primary mt-3" to="/signin">{{ t('nav.signIn') }}</router-link>
    </div>

    <template v-else>
      <p v-if="loading" class="state mt-4" aria-live="polite">{{ t('common.loading') }}</p>
      <div v-else-if="failed" class="state mt-4" role="alert">
        <p>{{ t('cookbook.loadError') }}</p>
        <button class="btn mt-3" type="button" @click="load">{{ t('common.retry') }}</button>
      </div>

      <template v-else>
        <section class="ruled p-4 mt-4" aria-labelledby="cookbook-saved">
          <h2 id="cookbook-saved" class="eyebrow">{{ t('cookbook.savedTitle') }}</h2>
          <p v-if="saved.length === 0" class="state text-sm">{{ t('cookbook.savedEmpty') }}</p>
          <ul v-else class="mt-2">
            <li v-for="row in saved" :key="row.id" class="row-line p-2">
              <router-link v-if="dishHref(row)" class="link" :to="dishHref(row)">{{ dishName(row) }}</router-link>
              <span v-else>{{ dishName(row) }}</span>
            </li>
          </ul>
        </section>

        <section class="ruled p-4 mt-4" aria-labelledby="cookbook-cooked">
          <h2 id="cookbook-cooked" class="eyebrow">{{ t('cookbook.cookedTitle') }}</h2>
          <p v-if="cooked.length === 0" class="state text-sm">{{ t('cookbook.cookedEmpty') }}</p>
          <ul v-else class="mt-2">
            <li v-for="row in cooked" :key="row.id" class="row-line p-2">
              <router-link v-if="dishHref(row)" class="link" :to="dishHref(row)">{{ dishName(row) }}</router-link>
              <span v-else>{{ dishName(row) }}</span>
            </li>
          </ul>
        </section>
      </template>
    </template>
  </section>
</template>
