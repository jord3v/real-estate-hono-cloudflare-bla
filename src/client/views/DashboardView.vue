<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '../api'
import { useAppStore } from '../stores/app'

const store = useAppStore()
const data = ref<{ agencyName: string; totalUsers: number; activeUsers: number; settingsComplete: boolean } | null>(null)
const error = ref('')

onMounted(async () => {
  try {
    data.value = await api('/api/dashboard')
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Não foi possível carregar o início.'
  }
})
</script>

<template>
  <main class="page">
    <div class="page-head">
      <h1 class="page-title">Início</h1>
      <div class="head-actions">
        <RouterLink class="btn btn-outline" to="/site">Ver site público</RouterLink>
      </div>
    </div>

    <p v-if="error" class="card card-pad text-sm" style="color: #b91c1c">{{ error }}</p>
    <div v-else class="grid gap-4 md:grid-cols-3">
      <section class="card card-pad">
        <p class="text-sm font-semibold text-slate-500" style="margin: 0 0 .5rem">Imobiliária ou corretor</p>
        <p class="text-xl font-bold" style="margin: 0">{{ data?.agencyName || store.agencyName || 'Não informado' }}</p>
      </section>
      <section class="card card-pad">
        <p class="text-sm font-semibold text-slate-500" style="margin: 0 0 .5rem">Usuários</p>
        <p class="text-xl font-bold" style="margin: 0">
          {{ data ? `${data.activeUsers} ativo${data.activeUsers === 1 ? '' : 's'} de ${data.totalUsers}` : 'Carregando...' }}
        </p>
      </section>
      <section class="card card-pad">
        <p class="text-sm font-semibold text-slate-500" style="margin: 0 0 .5rem">Configurações</p>
        <p class="text-xl font-bold" style="margin: 0">
          {{ data ? (data.settingsComplete ? 'Completas' : 'Incompletas') : 'Carregando...' }}
        </p>
        <RouterLink v-if="store.isAdmin" class="text-sm font-semibold text-blue-700 no-underline" to="/painel/configuracoes">
          Abrir configurações
        </RouterLink>
      </section>
    </div>
  </main>
</template>
