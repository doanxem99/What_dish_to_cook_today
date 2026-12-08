import { createApp } from 'vue'
import appVue from './app.vue'
import router from './router'
import { createPinia } from 'pinia'
import { useAuthStore } from './assets/store/auth_store'
import { setSessionExpiredHandler } from './api'
import { initI18n } from './i18n'
import { initTheme } from './theme'

import FontAwesome from './plugins/fontAwesome'

import './tailwind.css' 
import './assets/css/main.css'
import './assets/css/theme.css'

const pinia = createPinia();

initTheme();
initI18n().then(async () => {
  const app = createApp(appVue);
  app.use(pinia)
    .use(router)
    .component('font-awesome-icon', FontAwesome);
  //Refresh the stored account before the first guard run, so a role change shows after reload.
  await useAuthStore(pinia).hydrate();
  //One redirect for a dead token: clear the stale account and keep the path for sign-in.
  setSessionExpiredHandler(() => {
    const auth = useAuthStore(pinia)
    if (!auth.isLogin) return
    const current = router.currentRoute.value
    auth.expireSession()
    if (current.path === '/signin') return
    router.replace({ path: '/signin', query: { next: current.fullPath } }).catch(() => {})
  })
  app.mount('#app');
});