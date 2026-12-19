<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '../api'
import { useAppStore } from '../stores/app'
import { normalize } from '../utils'
import type { PublicUser } from '../../shared/types'
import ConfirmModal from '../components/ConfirmModal.vue'

const store = useAppStore()
const users = ref<PublicUser[]>([])
const search = ref('')
const loading = ref(true)
const error = ref('')
const deleting = ref<PublicUser | null>(null)
const busy = ref(false)

const filtered = computed(() => {
  const term = normalize(search.value.trim())
  if (!term) return users.value
  return users.value.filter((user) =>
    normalize(`${user.name} ${user.email} ${user.role} ${user.status}`).includes(term)
  )
})

function roleLabel(role: string): string {
  return role === 'administrador' ? 'Administrador' : role === 'corretor' ? 'Corretor' : 'Assistente'
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await api<{ users: PublicUser[] }>('/api/users')
    users.value = data.users
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Não foi possível carregar os usuários.'
  } finally {
    loading.value = false
  }
}

async function confirmDelete() {
  if (!deleting.value) return
  busy.value = true
  try {
    await api(`/api/users/${deleting.value.id}`, { method: 'DELETE' })
    store.toast('Usuário excluído.')
    deleting.value = null
    await load()
  } catch (err) {
    store.toast(err instanceof Error ? err.message : 'Não foi possível excluir.', true)
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <main class="page">
    <div class="page-head">
      <h1 class="page-title">Usuários</h1>
      <div class="head-actions">
        <RouterLink class="btn btn-outline" to="/painel">Voltar</RouterLink>
        <RouterLink class="btn btn-primary" to="/painel/usuarios/novo">Novo usuário</RouterLink>
      </div>
    </div>

    <div class="search-input" style="margin-bottom: 1rem">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" />
      </svg>
      <input v-model="search" class="input" maxlength="120" placeholder="Buscar usuário" aria-label="Buscar usuário" />
    </div>

    <p v-if="loading" class="card card-pad text-sm">Carregando usuários...</p>
    <p v-else-if="error" class="card card-pad text-sm" style="color: #b91c1c">{{ error }}</p>
    <p v-else-if="!filtered.length" class="card card-pad text-sm text-slate-500">Nenhum usuário encontrado.</p>
    <section v-else class="card" style="overflow: hidden">
      <div
        v-for="user in filtered"
        :key="user.id"
        class="flex flex-wrap items-center gap-3"
        style="padding: 1rem 1.25rem; border-bottom: 1px solid #e2e8f0"
      >
        <div class="min-w-0" style="flex: 1 1 14rem">
          <p class="font-semibold" style="margin: 0; overflow-wrap: anywhere">
            {{ user.name }}
            <span v-if="user.id === store.user?.id" class="badge" style="margin-left: .5rem">Você</span>
          </p>
          <p class="text-sm text-slate-500" style="margin: .125rem 0 0; overflow-wrap: anywhere">{{ user.email }}</p>
        </div>
        <span class="badge">{{ roleLabel(user.role) }}</span>
        <span class="badge" :class="{ 'badge-muted': user.status !== 'ativo' }">
          {{ user.status === 'ativo' ? 'Ativo' : 'Inativo' }}
        </span>
        <div class="flex gap-2">
          <RouterLink class="btn btn-outline" :to="`/painel/usuarios/${user.id}`">Editar</RouterLink>
          <button
            type="button"
            class="btn btn-outline"
            style="color: #b91c1c"
            :disabled="user.id === store.user?.id"
            @click="deleting = user"
          >
            Excluir
          </button>
        </div>
      </div>
    </section>

    <ConfirmModal
      v-if="deleting"
      title="Excluir usuário"
      :message="`Excluir ${deleting.name} (${deleting.email})? Esta ação não pode ser desfeita.`"
      confirm-label="Excluir"
      :busy="busy"
      @cancel="deleting = null"
      @confirm="confirmDelete"
    />
  </main>
</template>
