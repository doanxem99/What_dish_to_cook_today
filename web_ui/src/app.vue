<script>
import Navbar from './components/navbar.vue'
import AskPanel from './components/ask_panel.vue'
import Footer from './views/footer.vue'
import { useI18n } from './i18n'

export default {
  components: { Navbar, AskPanel, Footer },
  data() {
    return {
      //The open dish of the current page, handed to the Ask panel so it needs no second request.
      openDishId: ''
    }
  },
  computed: {
    t() { return useI18n().t }
  },
  watch: {
    $route() { this.openDishId = '' }
  },
  methods: {
    setOpenDish(id) { this.openDishId = typeof id === 'string' ? id : '' }
  }
}
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <a class="skip-link" href="#main">{{ t('common.skip') }}</a>
    <Navbar />
    <main id="main" class="flex-1">
      <router-view @dish-context="setOpenDish" />
    </main>
    <Footer />
    <AskPanel :open-dish-id="openDishId" />
  </div>
</template>
