<script setup lang="ts">
import { reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api, ApiError } from '../api'
import { focusFirstInvalid, validEmail } from '../utils'
import Field from '../components/Field.vue'

const email = ref('')
const errors = reactive<Record<string, string>>({})
const busy = ref(false)
const message = ref('')

async function submit() {
  delete errors.email
  if (!validEmail(email.value)) {
    errors.email = 'Informe um e-mail válido.'
    return focusFirstInvalid()
  }
  busy.value = true
  try {
    const data = await api<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: email.value })
    })
    message.value = data.message
  } catch (error) {
    if (error instanceof ApiError && error.fields.email) errors.email = error.fields.email
    else errors.email = error instanceof Error ? error.message : 'Não foi possível enviar agora.'
    focusFirstInvalid()
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="min-h-screen flex items-center justify-center px-4 py-10">
    <section class="card card-pad w-full" style="max-width: 26rem">
      <h1 class="page-title" style="margin-bottom: .25rem">Esqueci minha senha</h1>
      <p class="text-sm text-slate-500" style="margin: 0 0 1.5rem">
        Informe o e-mail de acesso para receber as instruções.
      </p>
      <p v-if="message" class="text-sm" style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: .5rem; padding: .75rem 1rem; margin: 0 0 1rem">
        {{ message }}
      </p>
      <form @submit.prevent="submit">
        <Field label="E-mail" span="span-12" :error="errors.email">
          <input v-model="email" class="input" type="email" maxlength="160" autocomplete="email" :aria-invalid="Boolean(errors.email)" @input="delete errors.email" />
        </Field>
        <button type="submit" class="btn btn-primary w-full" style="margin-top: 1.25rem" :disabled="busy">
          {{ busy ? 'Enviando...' : 'Enviar instruções' }}
        </button>
      </form>
      <RouterLink class="text-sm font-semibold text-blue-700 no-underline inline-block" style="margin-top: 1rem" to="/login">
        Voltar para o login
      </RouterLink>
    </section>
  </main>
</template>
