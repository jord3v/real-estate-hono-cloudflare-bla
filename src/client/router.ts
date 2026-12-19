import { createRouter, createWebHistory } from 'vue-router'
import { useAppStore } from './stores/app'

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/painel' },
    { path: '/setup', name: 'setup', component: () => import('./views/SetupView.vue') },
    { path: '/login', name: 'login', component: () => import('./views/LoginView.vue') },
    {
      path: '/esqueci-minha-senha',
      name: 'forgot-password',
      component: () => import('./views/ForgotPasswordView.vue')
    },
    {
      path: '/redefinir-senha',
      name: 'reset-password',
      component: () => import('./views/ResetPasswordView.vue')
    },
    { path: '/site', name: 'public-site', component: () => import('./views/PublicSiteView.vue') },
    {
      path: '/painel',
      name: 'dashboard',
      component: () => import('./views/DashboardView.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/painel/usuarios',
      name: 'users',
      component: () => import('./views/UsersView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true }
    },
    {
      path: '/painel/usuarios/novo',
      name: 'user-new',
      component: () => import('./views/UserFormView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true }
    },
    {
      path: '/painel/usuarios/:id',
      name: 'user-edit',
      component: () => import('./views/UserFormView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true }
    },
    {
      path: '/painel/configuracoes',
      name: 'settings',
      component: () => import('./views/SettingsView.vue'),
      meta: { requiresAuth: true, requiresAdmin: true }
    },
    { path: '/:pathMatch(.*)*', redirect: '/painel' }
  ]
})

router.beforeEach(async (to) => {
  const store = useAppStore()
  await store.bootstrap()
  if (store.setupRequired) {
    return to.name === 'setup' || to.name === 'public-site' ? true : { name: 'setup' }
  }
  if (to.name === 'setup') {
    return store.user ? { name: 'dashboard' } : { name: 'login' }
  }
  if (to.meta.requiresAuth && !store.user) return { name: 'login' }
  if (to.meta.requiresAdmin && !store.isAdmin) return { name: 'dashboard' }
  if ((to.name === 'login' || to.name === 'forgot-password') && store.user) {
    return { name: 'dashboard' }
  }
  return true
})
