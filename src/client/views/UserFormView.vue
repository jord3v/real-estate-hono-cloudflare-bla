<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid, maskPhone, validEmail } from '../utils'
import type { PublicUser, UserRole, UserStatus } from '../../shared/types'
import Field from '../components/Field.vue'
import Stepper from '../components/Stepper.vue'

const route = useRoute()
const router = useRouter()
const store = useAppStore()
const userId = computed(() => (route.params.id ? String(route.params.id) : null))
const steps = ['Dados', 'Acesso', 'Revisão']
const step = ref(0)
const busy = ref(false)
const loading = ref(Boolean(userId.value))
const errors = reactive<Record<string, string>>({})

const form = reactive({
  name: '',
  email: '',
  role: 'corretor' as UserRole,
  status: 'ativo' as UserStatus,
  phone: '',
  whatsapp: '',
  creci: '',
  notes: '',
  password: ''
})

const roles: { value: UserRole; label: string }[] = [
  { value: 'administrador', label: 'Administrador' },
  { value: 'corretor', label: 'Corretor' },
  { value: 'assistente', label: 'Assistente' }
]

function validate(current: number): boolean {
  for (const key of Object.keys(errors)) delete errors[key]
  if (current === 0 && form.name.trim().length < 2) errors.name = 'Informe o nome.'
  if (current === 1) {
    if (!validEmail(form.email)) errors.email = 'Informe um e-mail válido.'
    if (!userId.value && form.password.length < 8) {
      errors.password = 'A senha deve ter pelo menos 8 caracteres.'
    } else if (form.password && form.password.length < 8) {
      errors.password = 'A senha deve ter pelo menos 8 caracteres.'
    }
  }
  const ok = Object.keys(errors).length === 0
  if (!ok) focusFirstInvalid()
  return ok
}

function next() {
  if (validate(step.value)) step.value = Math.min(step.value + 1, steps.length - 1)
}

function select(target: number) {
  if (target < step.value) step.value = target
  else if (target === step.value + 1) next()
}

async function save() {
  for (let i = 0; i < steps.length - 1; i++) {
    if (!validate(i)) {
      step.value = i
      return
    }
  }
  busy.value = true
  try {
    if (userId.value) {
      await api(`/api/users/${userId.value}`, { method: 'PUT', body: JSON.stringify(form) })
      store.toast('Usuário atualizado.')
    } else {
      await api('/api/users', { method: 'POST', body: JSON.stringify(form) })
      store.toast('Usuário criado.')
    }
    await router.replace('/painel/usuarios')
  } catch (error) {
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      Object.assign(errors, error.fields)
      step.value = errors.name || errors.phone || errors.whatsapp || errors.creci || errors.notes ? 0 : 1
      focusFirstInvalid()
    } else {
      store.toast(error instanceof Error ? error.message : 'Não foi possível salvar.', true)
    }
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  if (!userId.value) return
  try {
    const data = await api<{ users: PublicUser[] }>('/api/users')
    const user = data.users.find((item) => item.id === userId.value)
    if (!user) throw new Error('Usuário não encontrado.')
    Object.assign(form, {
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      phone: user.phone ?? '',
      whatsapp: user.whatsapp ?? '',
      creci: user.creci ?? '',
      notes: user.notes ?? '',
      password: ''
    })
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível carregar o usuário.', true)
    await router.replace('/painel/usuarios')
  } finally {
    loading.value = false
  }
})

function roleLabel(role: string): string {
  return roles.find((item) => item.value === role)?.label ?? role
}
</script>

<template>
  <main class="page">
    <div class="page-head">
      <h1 class="page-title">{{ userId ? 'Editar usuário' : 'Novo usuário' }}</h1>
      <div class="head-actions">
        <RouterLink class="btn btn-outline" to="/painel/usuarios">Voltar</RouterLink>
      </div>
    </div>

    <p v-if="loading" class="card card-pad text-sm">Carregando usuário...</p>
    <section v-else class="card card-pad">
      <Stepper :steps="steps" :current="step" @select="select" />

      <div v-if="step === 0" class="form-grid">
        <Field label="Nome" span="span-6" :error="errors.name">
          <input v-model="form.name" class="input" maxlength="120" :aria-invalid="Boolean(errors.name)" @input="delete errors.name" />
        </Field>
        <Field label="CRECI" span="span-6" :error="errors.creci">
          <input v-model="form.creci" class="input" maxlength="40" :aria-invalid="Boolean(errors.creci)" @input="delete errors.creci" />
        </Field>
        <Field label="Telefone" span="span-6" :error="errors.phone">
          <input v-model="form.phone" class="input" inputmode="tel" maxlength="20" placeholder="(11) 3333-3333" :aria-invalid="Boolean(errors.phone)" @input="form.phone = maskPhone(form.phone); delete errors.phone" />
        </Field>
        <Field label="WhatsApp" span="span-6" :error="errors.whatsapp">
          <input v-model="form.whatsapp" class="input" inputmode="tel" maxlength="20" placeholder="(11) 99999-9999" :aria-invalid="Boolean(errors.whatsapp)" @input="form.whatsapp = maskPhone(form.whatsapp); delete errors.whatsapp" />
        </Field>
        <Field label="Observações" span="span-12" :error="errors.notes">
          <textarea v-model="form.notes" class="input" rows="3" maxlength="500" :aria-invalid="Boolean(errors.notes)" @input="delete errors.notes" />
        </Field>
      </div>

      <div v-else-if="step === 1" class="form-grid">
        <Field label="E-mail" span="span-6" :error="errors.email">
          <input v-model="form.email" class="input" type="email" maxlength="160" :aria-invalid="Boolean(errors.email)" @input="delete errors.email" />
        </Field>
        <Field :label="userId ? 'Nova senha (opcional)' : 'Senha'" span="span-6" :error="errors.password">
          <input v-model="form.password" class="input" type="password" maxlength="128" autocomplete="new-password" :aria-invalid="Boolean(errors.password)" @input="delete errors.password" />
        </Field>
        <Field label="Papel" span="span-12" :error="errors.role">
          <div class="grid gap-3 sm:grid-cols-3">
            <button
              v-for="role in roles"
              :key="role.value"
              type="button"
              class="option-card"
              :class="{ selected: form.role === role.value }"
              @click="form.role = role.value; delete errors.role"
            >
              <span>{{ role.label }}</span>
              <span v-if="form.role === role.value" class="check" aria-hidden="true">✓</span>
            </button>
          </div>
        </Field>
        <Field label="Status" span="span-12" :error="errors.status">
          <div class="grid gap-3 sm:grid-cols-2">
            <button type="button" class="option-card" :class="{ selected: form.status === 'ativo' }" @click="form.status = 'ativo'; delete errors.status">
              <span>Ativo</span><span v-if="form.status === 'ativo'" class="check" aria-hidden="true">✓</span>
            </button>
            <button type="button" class="option-card" :class="{ selected: form.status === 'inativo' }" @click="form.status = 'inativo'; delete errors.status">
              <span>Inativo</span><span v-if="form.status === 'inativo'" class="check" aria-hidden="true">✓</span>
            </button>
          </div>
        </Field>
      </div>

      <div v-else>
        <dl class="review-list">
          <div class="review-row"><dt>Nome</dt><dd>{{ form.name }}</dd></div>
          <div class="review-row"><dt>E-mail</dt><dd>{{ form.email }}</dd></div>
          <div class="review-row"><dt>Papel</dt><dd>{{ roleLabel(form.role) }}</dd></div>
          <div class="review-row"><dt>Status</dt><dd>{{ form.status === 'ativo' ? 'Ativo' : 'Inativo' }}</dd></div>
          <div class="review-row"><dt>WhatsApp</dt><dd>{{ form.whatsapp || 'Não informado' }}</dd></div>
          <div class="review-row"><dt>CRECI</dt><dd>{{ form.creci || 'Não informado' }}</dd></div>
        </dl>
      </div>

      <div class="form-actions">
        <button v-if="step > 0" type="button" class="btn btn-outline" :disabled="busy" @click="step--">Voltar</button>
        <span v-else />
        <div class="right">
          <button v-if="step < steps.length - 1" type="button" class="btn btn-primary" @click="next">Avançar</button>
          <button v-else type="button" class="btn btn-primary" :disabled="busy" @click="save">
            {{ busy ? 'Salvando...' : 'Salvar usuário' }}
          </button>
        </div>
      </div>
    </section>
  </main>
</template>
