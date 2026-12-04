import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../assets/store/auth_store'
import { guardDecision, CHANGE_PASSWORD_PATH } from '../components/admin/admin_guard'
import { t } from '../i18n'
import { setPageTitle } from '../assets/js/page_title'
import { routes } from './routes'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

//The dish detail view replaces this suffix with the dish name once it has loaded.
router.afterEach((to) => {
  setPageTitle(to.meta && to.meta.title ? t(to.meta.title) : '')
})

//vue-router 5 deprecates the next() callback: the guard returns its decision instead.
router.beforeEach((to) => {
  const auth = useAuthStore()
  const decision = guardDecision(
    { isLogin: auth.isLogin, isAdmin: auth.isAdmin, mustChange: auth.mustChange },
    to
  )
  if (decision === 'allow' || decision === 'forbidden') {
    return true
  }
  if (decision.remember) {
    auth.jumpPage = to.fullPath
  }
  //A forced password change returns the user to the page they asked for.
  if (decision.redirect === CHANGE_PASSWORD_PATH) {
    auth.jumpPage = to.fullPath
  }
  if (decision.redirect === '/signin') {
    return { path: '/signin', replace: true }
  }
  return decision.redirect
})

export default router
