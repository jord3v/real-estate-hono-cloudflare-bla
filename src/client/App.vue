<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { useAppStore } from './stores/app'
import Toasts from './components/Toasts.vue'

const route = useRoute()
const router = useRouter()
const store = useAppStore()

const inPanel = computed(() => route.path.startsWith('/painel'))

async function logout() {
  await store.logout()
  await router.replace('/login')
}

function roleLabel(role: string): string {
  return role === 'administrador' ? 'Administrador' : role === 'corretor' ? 'Corretor' : 'Assistente'
}
</script>

<template>
  <div v-if="inPanel" class="min-h-screen">
    <header class="bg-white border-b border-slate-200 sticky top-0" style="z-index: 40">
      <div class="flex items-center justify-between gap-4 px-4 md:px-6" style="min-height: 4rem; max-width: 90rem; margin: 0 auto">
        <RouterLink to="/painel" class="font-bold text-slate-900 no-underline" style="overflow-wrap: anywhere">
          {{ store.agencyName || 'Painel Imobiliário' }}
        </RouterLink>
        <div v-if="store.user" class="flex items-center gap-3" style="margin-left: auto">
          <div class="text-right hidden sm:block">
            <p class="text-sm font-semibold" style="margin: 0">{{ store.user.name }}</p>
            <p class="text-xs text-slate-500" style="margin: 0">{{ roleLabel(store.user.role) }}</p>
          </div>
          <button type="button" class="btn btn-outline" @click="logout">Sair</button>
        </div>
      </div>
      <nav class="px-4 md:px-6 flex gap-1 overflow-x-auto" style="max-width: 90rem; margin: 0 auto" aria-label="Painel">
        <RouterLink
          to="/painel"
          class="px-3 py-2 text-sm font-semibold no-underline border-b-2"
          :class="route.path === '/painel' ? 'text-blue-700 border-blue-700' : 'text-slate-600 border-transparent'"
        >
          Início
        </RouterLink>
        <RouterLink
          v-if="store.isAdmin"
          to="/painel/usuarios"
          class="px-3 py-2 text-sm font-semibold no-underline border-b-2"
          :class="route.path.startsWith('/painel/usuarios') ? 'text-blue-700 border-blue-700' : 'text-slate-600 border-transparent'"
        >
          Usuários
        </RouterLink>
        <RouterLink
          v-if="store.isAdmin"
          to="/painel/configuracoes"
          class="px-3 py-2 text-sm font-semibold no-underline border-b-2"
          :class="route.path.startsWith('/painel/configuracoes') ? 'text-blue-700 border-blue-700' : 'text-slate-600 border-transparent'"
        >
          Configurações
        </RouterLink>
      </nav>
    </header>
    <RouterView />
  </div>
  <RouterView v-else />
  <Toasts />
</template>
