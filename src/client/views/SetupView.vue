<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid, maskDocument, maskPhone, validEmail } from '../utils'
import {
  DEFAULT_APPEARANCE,
  EMPTY_SETTINGS,
  THEMES,
  type AgencySettings,
  type PublicUser,
  type SiteAppearance
} from '../../shared/types'
import AddressFields from '../components/AddressFields.vue'
import Field from '../components/Field.vue'
import Stepper from '../components/Stepper.vue'

const router = useRouter()
const store = useAppStore()
const steps = ['Administrador', 'Dados', 'Endereço', 'Site público', 'Revisão']
const step = ref(0)
const busy = ref(false)
const errors = reactive<Record<string, string>>({})

const admin = reactive({ name: '', email: '', password: '', passwordConfirmation: '' })
const settings = reactive<AgencySettings>({ ...EMPTY_SETTINGS })
const appearance = reactive<SiteAppearance>({ ...DEFAULT_APPEARANCE })
const colors = ['#1d4ed8', '#0f766e', '#115e59', '#7c2d12', '#111827', '#9d174d']

function setError(key: string, message: string) {
  errors[key] = message
}

function validate(current: number): boolean {
  for (const key of Object.keys(errors)) delete errors[key]
  if (current === 0) {
    if (admin.name.trim().length < 2) setError('admin.name', 'Informe seu nome.')
    if (!validEmail(admin.email)) setError('admin.email', 'Informe um e-mail válido.')
    if (admin.password.length < 8) setError('admin.password', 'A senha deve ter pelo menos 8 caracteres.')
    if (admin.password !== admin.passwordConfirmation) {
      setError('admin.passwordConfirmation', 'As senhas não conferem.')
    }
  }
  if (current === 1) {
    if (settings.agencyName.trim().length < 2) {
      setError('settings.agencyName', 'Informe o nome da imobiliária ou do corretor.')
    }
    if (settings.email && !validEmail(settings.email)) setError('settings.email', 'Informe um e-mail válido.')
  }
  if (current === 3) {
    if (!appearance.theme) setError('appearance.theme', 'Escolha um tema.')
    if (!/^#[0-9a-fA-F]{6}$/.test(appearance.primaryColor)) {
      setError('appearance.primaryColor', 'Escolha uma cor válida.')
    }
  }
  const ok = Object.keys(errors).length === 0
  if (!ok) focusFirstInvalid()
  return ok
}

function next() {
  if (validate(step.value)) step.value = Math.min(step.value + 1, steps.length - 1)
}

function back() {
  step.value = Math.max(step.value - 1, 0)
}

function select(target: number) {
  if (target < step.value) step.value = target
  else if (target === step.value + 1) next()
}

async function finish() {
  for (let i = 0; i < steps.length - 1; i++) {
    if (!validate(i)) {
      step.value = i
      return
    }
  }
  busy.value = true
  try {
    const data = await api<{ user: PublicUser; agencyName: string }>('/api/setup', {
      method: 'POST',
      body: JSON.stringify({ admin, settings, appearance })
    })
    store.setSession(data.user, data.agencyName)
    store.toast('Configuração concluída.')
    await router.replace('/painel')
  } catch (error) {
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      Object.assign(errors, error.fields)
      const first = Object.keys(error.fields)[0]
      step.value = first.startsWith('admin.') ? 0 : first.startsWith('settings.') ? 1 : 3
      focusFirstInvalid()
    } else {
      store.toast(error instanceof Error ? error.message : 'Não foi possível concluir.', true)
      if (error instanceof ApiError && error.status === 409) {
        await store.bootstrap(true)
        await router.replace('/login')
      }
    }
  } finally {
    busy.value = false
  }
}

function themeLabel(value: string): string {
  return THEMES.find((theme) => theme.value === value)?.label ?? value
}
</script>

<template>
  <main class="page">
    <div class="page-head">
      <h1 class="page-title">Configuração inicial</h1>
    </div>
    <section class="card card-pad">
      <Stepper :steps="steps" :current="step" @select="select" />

      <div v-if="step === 0" class="form-grid">
        <Field label="Seu nome" span="span-6" :error="errors['admin.name']">
          <input v-model="admin.name" class="input" maxlength="120" autocomplete="name" :aria-invalid="Boolean(errors['admin.name'])" @input="delete errors['admin.name']" />
        </Field>
        <Field label="E-mail" span="span-6" :error="errors['admin.email']">
          <input v-model="admin.email" class="input" type="email" maxlength="160" autocomplete="email" :aria-invalid="Boolean(errors['admin.email'])" @input="delete errors['admin.email']" />
        </Field>
        <Field label="Senha" span="span-6" :error="errors['admin.password']">
          <input v-model="admin.password" class="input" type="password" maxlength="128" autocomplete="new-password" :aria-invalid="Boolean(errors['admin.password'])" @input="delete errors['admin.password']" />
        </Field>
        <Field label="Confirmar senha" span="span-6" :error="errors['admin.passwordConfirmation']">
          <input v-model="admin.passwordConfirmation" class="input" type="password" maxlength="128" autocomplete="new-password" :aria-invalid="Boolean(errors['admin.passwordConfirmation'])" @input="delete errors['admin.passwordConfirmation']" />
        </Field>
      </div>

      <div v-else-if="step === 1" class="form-grid">
        <Field label="Nome da imobiliária ou corretor" span="span-8" :error="errors['settings.agencyName']">
          <input v-model="settings.agencyName" class="input" maxlength="160" :aria-invalid="Boolean(errors['settings.agencyName'])" @input="delete errors['settings.agencyName']" />
        </Field>
        <Field label="CRECI" span="span-4" :error="errors['settings.creci']">
          <input v-model="settings.creci" class="input" maxlength="40" :aria-invalid="Boolean(errors['settings.creci'])" @input="delete errors['settings.creci']" />
        </Field>
        <Field label="CPF/CNPJ" span="span-4" :error="errors['settings.document']">
          <input v-model="settings.document" class="input" inputmode="numeric" maxlength="18" :aria-invalid="Boolean(errors['settings.document'])" @input="settings.document = maskDocument(settings.document); delete errors['settings.document']" />
        </Field>
        <Field label="WhatsApp" span="span-4" :error="errors['settings.whatsapp']">
          <input v-model="settings.whatsapp" class="input" inputmode="tel" maxlength="20" placeholder="(11) 99999-9999" :aria-invalid="Boolean(errors['settings.whatsapp'])" @input="settings.whatsapp = maskPhone(settings.whatsapp); delete errors['settings.whatsapp']" />
        </Field>
        <Field label="Telefone" span="span-4" :error="errors['settings.phone']">
          <input v-model="settings.phone" class="input" inputmode="tel" maxlength="20" placeholder="(11) 3333-3333" :aria-invalid="Boolean(errors['settings.phone'])" @input="settings.phone = maskPhone(settings.phone); delete errors['settings.phone']" />
        </Field>
        <Field label="E-mail de contato" span="span-6" :error="errors['settings.email']">
          <input v-model="settings.email" class="input" type="email" maxlength="160" :aria-invalid="Boolean(errors['settings.email'])" @input="delete errors['settings.email']" />
        </Field>
        <Field label="Site" span="span-6" :error="errors['settings.website']">
          <input v-model="settings.website" class="input" maxlength="200" placeholder="www.exemplo.com.br" :aria-invalid="Boolean(errors['settings.website'])" @input="delete errors['settings.website']" />
        </Field>
      </div>

      <div v-else-if="step === 2" class="form-grid">
        <AddressFields :model="settings" :errors="errors" prefix="settings" />
      </div>

      <div v-else-if="step === 3">
        <div class="form-grid">
          <Field label="Tema" span="span-12" :error="errors['appearance.theme']">
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <button
                v-for="theme in THEMES"
                :key="theme.value"
                type="button"
                class="option-card"
                :class="{ selected: appearance.theme === theme.value }"
                @click="appearance.theme = theme.value; delete errors['appearance.theme']"
              >
                <span>{{ theme.label }}</span>
                <span v-if="appearance.theme === theme.value" class="check" aria-hidden="true">✓</span>
              </button>
            </div>
          </Field>
          <Field label="Cor principal" span="span-6" :error="errors['appearance.primaryColor']">
            <div class="flex items-center gap-2 flex-wrap">
              <button
                v-for="color in colors"
                :key="color"
                type="button"
                class="w-10 h-10 rounded-lg border"
                :style="{ backgroundColor: color, borderColor: appearance.primaryColor === color ? '#0f172a' : '#cbd5e1', borderWidth: appearance.primaryColor === color ? '3px' : '1px' }"
                :aria-label="`Cor ${color}`"
                @click="appearance.primaryColor = color; delete errors['appearance.primaryColor']"
              />
              <input v-model="appearance.primaryColor" class="input" style="width: 7rem" maxlength="7" :aria-invalid="Boolean(errors['appearance.primaryColor'])" @input="delete errors['appearance.primaryColor']" />
            </div>
          </Field>
          <Field label="Título da capa" span="span-6" :error="errors['appearance.heroTitle']">
            <input v-model="appearance.heroTitle" class="input" maxlength="120" :aria-invalid="Boolean(errors['appearance.heroTitle'])" @input="delete errors['appearance.heroTitle']" />
          </Field>
          <Field label="Subtítulo da capa" span="span-12" :error="errors['appearance.heroSubtitle']">
            <input v-model="appearance.heroSubtitle" class="input" maxlength="220" :aria-invalid="Boolean(errors['appearance.heroSubtitle'])" @input="delete errors['appearance.heroSubtitle']" />
          </Field>
        </div>
      </div>

      <div v-else>
        <dl class="review-list">
          <div class="review-row"><dt>Administrador</dt><dd>{{ admin.name }} — {{ admin.email }}</dd></div>
          <div class="review-row"><dt>Imobiliária ou corretor</dt><dd>{{ settings.agencyName }}</dd></div>
          <div class="review-row"><dt>CRECI</dt><dd>{{ settings.creci || 'Não informado' }}</dd></div>
          <div class="review-row"><dt>WhatsApp</dt><dd>{{ settings.whatsapp || 'Não informado' }}</dd></div>
          <div class="review-row"><dt>Endereço</dt><dd>{{ [settings.street, settings.number, settings.district, settings.city, settings.state].filter(Boolean).join(', ') || 'Não informado' }}</dd></div>
          <div class="review-row"><dt>Tema do site</dt><dd>{{ themeLabel(appearance.theme) }}</dd></div>
          <div class="review-row"><dt>Cor principal</dt><dd>{{ appearance.primaryColor }}</dd></div>
        </dl>
      </div>

      <div class="form-actions">
        <button v-if="step > 0" type="button" class="btn btn-outline" :disabled="busy" @click="back">Voltar</button>
        <span v-else />
        <div class="right">
          <button v-if="step < steps.length - 1" type="button" class="btn btn-primary" @click="next">Avançar</button>
          <button v-else type="button" class="btn btn-primary" :disabled="busy" @click="finish">
            {{ busy ? 'Concluindo...' : 'Concluir configuração' }}
          </button>
        </div>
      </div>
    </section>
  </main>
</template>
