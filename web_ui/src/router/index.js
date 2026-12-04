import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '../assets/store/auth_store'
import { guardDecision, CHANGE_PASSWORD_PATH } from '../components/admin/admin_guard'
import { t } from '../i18n'
import { setPageTitle } from '../assets/js/page_title'
import homeView from '../views/home_view.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: homeView,
      meta: { title: 'nav.home' }
    },
    {
      path: '/ingredients',
      name: 'ingredients',
      // route level code-splitting
      // this generates a separate chunk (About.[hash].js) for this route
      // which is lazy-loaded when the route is visited.
      component: () => import('../views/ingredients_view.vue'),
      meta: { title: 'nav.ingredients' }
    },
    {
      path: '/ingredient_detail',
      name: 'ingredient_detail',
      component: () => import('../views/ingredient_detail_view.vue'),
      meta: { title: 'nav.ingredients' }
    },
    {
      path: '/ingredient_edit',
      name: 'ingredient_edit',
      component: () => import('../views/ingredient_edit_view.vue'),
      meta: { title: 'common.edit' }
    },
    {
      path: '/dishes',
      name: 'dishes',
      component: () => import('../views/dishes_view.vue'),
      meta: { title: 'nav.dishes' }
    },
    {
      path: '/cuisines',
      name: 'cuisines',
      component: () => import('../views/cuisines_view.vue'),
      meta: { title: 'nav.cuisines' }
    },
    {
      path: '/cookbook',
      name: 'cookbook',
      component: () => import('../views/cookbook_view.vue'),
      meta: {
        requiresAuth: true,
        title: 'nav.cookbook'
      }
    },
    {
      path: '/dish_selection',
      redirect: '/'
    },
    {
      path: '/dish_detail',
      name: 'dish_detail',
      component: () => import('../views/dish_detail_view.vue'),
      //The dish name arrives with the fetch, so the view sets the full title after load
      meta: { title: 'nav.dishes' }
    },
    {
      path: '/cook/:dishId',
      name: 'cook',
      component: () => import('../views/cook_view.vue')
    },
    {
      path: '/dish_edit',
      name: 'dish_edit',
      component: () => import('../views/dish_edit_view.vue'),
      meta: { title: 'common.edit' }
    },
    {
      path: '/homemade',
      name: 'homemade_dishes',
      component: () => import('../views/homemade_dishes_view.vue'),
      meta: { title: 'nav.homemade' }
    },
    {
      path: '/about',
      name: 'about',
      component: () => import('../views/about_view.vue'),
      meta: { title: 'nav.about' }
    },
    {
      path: '/signin',
      name: 'signin',
      component: () => import('../views/signin_view.vue'),
      meta: { title: 'nav.signIn' }
    },
    {
      path: '/signup', 
      name: 'signup',
      component: () => import('../views/signup_view.vue'),
      meta: { title: 'nav.signUp' }
    },
    {
      path: '/profile',
      name: 'profile',
      component: () => import('../views/profile_view.vue'),
      meta: {
        requiresAuth: true,
        title: 'nav.profile'
      }
    },
    {
      path: '/change-password',
      name: 'change_password',
      component: () => import('../views/change_password_view.vue'),
      meta: { title: 'admin.password.title' }
    },
    {
      path: '/admin',
      component: () => import('../views/admin/admin_layout.vue'),
      meta: {
        requiresAdmin: true,
        title: 'admin.title'
      },
      children: [
        {
          path: '',
          name: 'admin_overview',
          component: () => import('../views/admin/admin_overview.vue'),
          meta: { title: 'admin.title' }
        },
        {
          path: 'jobs',
          name: 'admin_jobs',
          component: () => import('../views/admin/admin_jobs.vue'),
          meta: { title: 'admin.nav.jobs' }
        },
        {
          path: 'backups',
          name: 'admin_backups',
          component: () => import('../views/admin/admin_backups.vue'),
          meta: { title: 'admin.nav.backups' }
        },
        {
          path: 'users',
          name: 'admin_users',
          component: () => import('../views/admin/admin_users.vue'),
          meta: { title: 'admin.nav.users' }
        },
        {
          path: 'ai',
          name: 'admin_ai',
          component: () => import('../views/admin/admin_ai.vue'),
          meta: { title: 'admin.nav.ai' }
        },
        {
          path: 'audit',
          name: 'admin_audit',
          component: () => import('../views/admin/admin_audit.vue'),
          meta: { title: 'admin.nav.audit' }
        }
      ]
    }
  ]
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
