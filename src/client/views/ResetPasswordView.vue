<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid } from '../utils'
import Field from '../components/Field.vue'

const route = useRoute()
const router = useRouter()
const store = useAppStore()
const form = reactive({ password: '', passwordConfirmation: '' })
const errors = reactive<Record<string, string>>({})
const busy = ref(false)

async function submit() {
  for (const key of Object.keys(errors)) delete errors[key]
  if (form.password.length < 8) errors.password = 'A senha deve ter pelo menos 8 caracteres.'
  if (form.password !== form.passwordConfirmation) {
    errors.passwordConfirmation = 'As senhas não conferem.'
  }
  if (Object.keys(errors).length) return focusFirstInvalid()
  busy.value = true
  try {
    const data = await api<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        token: String(route.query.token ?? ''),
        password: form.password,
        passwordConfirmation: form.passwordConfirmation
      })
    })
    store.toast(data.message)
    await router.replace('/login')
  } catch (error) {
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      Object.assign(errors, error.fields)
    } else {
      errors.password = error instanceof Error ? error.message : 'Link inválido ou expirado.'
    }
    focusFirstInvalid()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="min-h-screen flex items-center justify-center px-4 py-10">
    <section class="card card-pad w-full" style="max-width: 26rem">
      <h1 class="page-title" style="margin-bottom: .25rem">Redefinir senha</h1>
      <p class="text-sm text-slate-500" style="margin: 0 0 1.5rem">Escolha uma nova senha para o seu acesso.</p>
      <form @submit.prevent="submit">
        <div class="grid gap-4">
          <Field label="Nova senha" span="span-12" :error="errors.password">
            <input v-model="form.password" class="input" type="password" maxlength="128" autocomplete="new-password" :aria-invalid="Boolean(errors.password)" @input="delete errors.password" />
          </Field>
          <Field label="Confirmar nova senha" span="span-12" :error="errors.passwordConfirmation">
            <input v-model="form.passwordConfirmation" class="input" type="password" maxlength="128" autocomplete="new-password" :aria-invalid="Boolean(errors.passwordConfirmation)" @input="delete errors.passwordConfirmation" />
          </Field>
        </div>
        <button type="submit" class="btn btn-primary w-full" style="margin-top: 1.25rem" :disabled="busy">
          {{ busy ? 'Salvando...' : 'Redefinir senha' }}
        </button>
      </form>
      <RouterLink class="text-sm font-semibold text-blue-700 no-underline inline-block" style="margin-top: 1rem" to="/login">
        Voltar para o login
      </RouterLink>
    </section>
  </main>
</template>
