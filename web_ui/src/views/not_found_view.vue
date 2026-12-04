<script>
import { useI18n } from '../i18n'

export default {
  computed: {
    t() { return useI18n().t },
    inAdmin() { return this.$route.path.startsWith('/admin') }
  }
}
</script>

<template>
  <section class="board py-10">
    <h1 class="board-title">{{ t('notFound.title') }}</h1>
    <p class="board-sub measure">{{ t('notFound.body') }}</p>
    <div class="mt-4 flex flex-wrap gap-2">
      <router-link v-if="inAdmin" class="btn" to="/admin">{{ t('admin.nav.overview') }}</router-link>
      <router-link class="btn btn-primary" to="/">{{ t('nav.home') }}</router-link>
      <router-link class="btn" to="/dishes">{{ t('nav.dishes') }}</router-link>
    </div>
  </section>
</template>
