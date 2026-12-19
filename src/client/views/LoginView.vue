<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid, validEmail } from '../utils'
import type { PublicUser } from '../../shared/types'
import Field from '../components/Field.vue'

const router = useRouter()
const store = useAppStore()
const form = reactive({ email: '', password: '' })
const errors = reactive<Record<string, string>>({})
const busy = ref(false)

async function submit() {
  for (const key of Object.keys(errors)) delete errors[key]
  if (!validEmail(form.email)) errors.email = 'Informe um e-mail válido.'
  if (!form.password) errors.password = 'Informe a senha.'
  if (Object.keys(errors).length) return focusFirstInvalid()
  busy.value = true
  try {
    const data = await api<{ user: PublicUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(form)
    })
    store.setSession(data.user)
    await store.bootstrap(true)
    await router.replace('/painel')
  } catch (error) {
    if (error instanceof ApiError && error.setupRequired) {
      await store.bootstrap(true)
      await router.replace('/setup')
      return
    }
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      Object.assign(errors, error.fields)
      focusFirstInvalid()
    } else {
      errors.password = error instanceof Error ? error.message : 'E-mail ou senha inválidos.'
      focusFirstInvalid()
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="min-h-screen flex items-center justify-center px-4 py-10">
    <section class="card card-pad w-full" style="max-width: 26rem">
      <h1 class="page-title" style="margin-bottom: .25rem">{{ store.agencyName || 'Painel Imobiliário' }}</h1>
      <p class="text-sm text-slate-500" style="margin: 0 0 1.5rem">Acesse o painel administrativo.</p>
      <form @submit.prevent="submit">
        <div class="grid gap-4">
          <Field label="E-mail" span="span-12" :error="errors.email">
            <input v-model="form.email" class="input" type="email" maxlength="160" autocomplete="email" :aria-invalid="Boolean(errors.email)" @input="delete errors.email" />
          </Field>
          <Field label="Senha" span="span-12" :error="errors.password">
            <input v-model="form.password" class="input" type="password" maxlength="128" autocomplete="current-password" :aria-invalid="Boolean(errors.password)" @input="delete errors.password" />
          </Field>
        </div>
        <button type="submit" class="btn btn-primary w-full" style="margin-top: 1.25rem" :disabled="busy">
          {{ busy ? 'Acessando...' : 'Acessar' }}
        </button>
      </form>
      <div class="flex items-center justify-between" style="margin-top: 1rem">
        <RouterLink class="text-sm font-semibold text-blue-700 no-underline" to="/esqueci-minha-senha">
          Esqueci minha senha
        </RouterLink>
        <RouterLink class="text-sm font-semibold text-blue-700 no-underline" to="/site">Ver site público</RouterLink>
      </div>
    </section>
  </main>
</template>
