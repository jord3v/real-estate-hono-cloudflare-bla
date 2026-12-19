<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api, ApiError } from '../api'
import { useAppStore } from '../stores/app'
import { focusFirstInvalid, maskDocument, maskPhone, validEmail } from '../utils'
import {
  DEFAULT_APPEARANCE,
  EMPTY_SETTINGS,
  THEMES,
  type AgencySettings,
  type SiteAppearance
} from '../../shared/types'
import AddressFields from '../components/AddressFields.vue'
import Field from '../components/Field.vue'
import Stepper from '../components/Stepper.vue'

const store = useAppStore()
const area = ref<'dados' | 'site'>('dados')
const dataSteps = ['Dados gerais', 'Contato', 'Endereço', 'Revisão']
const siteSteps = ['Tema', 'Componentes', 'Revisão']
const step = ref(0)
const busy = ref(false)
const loading = ref(true)
const errors = reactive<Record<string, string>>({})
const settings = reactive<AgencySettings>({ ...EMPTY_SETTINGS })
const appearance = reactive<SiteAppearance>({ ...DEFAULT_APPEARANCE })
const colors = ['#1d4ed8', '#0f766e', '#115e59', '#7c2d12', '#111827', '#9d174d']

const components: { key: keyof SiteAppearance; label: string }[] = [
  { key: 'showSearch', label: 'Busca' },
  { key: 'showHighlights', label: 'Destaques' },
  { key: 'showNeighborhoods', label: 'Bairros' },
  { key: 'showWhatsapp', label: 'Botão de WhatsApp' },
  { key: 'showAdvertise', label: 'Anuncie seu imóvel' }
]

function switchArea(next: 'dados' | 'site') {
  area.value = next
  step.value = 0
  for (const key of Object.keys(errors)) delete errors[key]
}

function validate(current: number): boolean {
  for (const key of Object.keys(errors)) delete errors[key]
  if (area.value === 'dados') {
    if (current === 0 && settings.agencyName.trim().length < 2) {
      errors.agencyName = 'Informe o nome da imobiliária ou do corretor.'
    }
    if (current === 1 && settings.email && !validEmail(settings.email)) {
      errors.email = 'Informe um e-mail válido.'
    }
  } else if (current === 0) {
    if (!appearance.theme) errors.theme = 'Escolha um tema.'
    if (!/^#[0-9a-fA-F]{6}$/.test(appearance.primaryColor)) {
      errors.primaryColor = 'Escolha uma cor válida.'
    }
  }
  const ok = Object.keys(errors).length === 0
  if (!ok) focusFirstInvalid()
  return ok
}

function next() {
  if (validate(step.value)) step.value++
}

function select(target: number) {
  if (target < step.value) step.value = target
  else if (target === step.value + 1) next()
}

async function save() {
  const total = area.value === 'dados' ? dataSteps.length : siteSteps.length
  for (let i = 0; i < total - 1; i++) {
    if (!validate(i)) {
      step.value = i
      return
    }
  }
  busy.value = true
  try {
    if (area.value === 'dados') {
      await api('/api/settings', { method: 'PUT', body: JSON.stringify(settings) })
      store.agencyName = settings.agencyName
      store.toast('Configurações salvas.')
    } else {
      await api('/api/site-appearance', { method: 'PUT', body: JSON.stringify(appearance) })
      store.toast('Site público atualizado.')
    }
  } catch (error) {
    if (error instanceof ApiError && Object.keys(error.fields).length) {
      Object.assign(errors, error.fields)
      focusFirstInvalid()
    } else {
      store.toast(error instanceof Error ? error.message : 'Não foi possível salvar.', true)
    }
  } finally {
    busy.value = false
  }
}

onMounted(async () => {
  try {
    const data = await api<{ settings: AgencySettings; appearance: SiteAppearance }>('/api/settings')
    Object.assign(settings, data.settings)
    Object.assign(appearance, data.appearance)
  } catch (error) {
    store.toast(error instanceof Error ? error.message : 'Não foi possível carregar as configurações.', true)
  } finally {
    loading.value = false
  }
})

function themeLabel(value: string): string {
  return THEMES.find((theme) => theme.value === value)?.label ?? value
}
</script>

<template>
  <main class="page">
    <div class="page-head">
      <h1 class="page-title">Configurações</h1>
      <div class="head-actions">
        <RouterLink class="btn btn-outline" to="/painel">Voltar</RouterLink>
        <RouterLink v-if="area === 'site'" class="btn btn-outline" to="/site">Ver prévia</RouterLink>
      </div>
    </div>

    <div class="toggle" role="tablist" aria-label="Área de configurações" style="margin-bottom: 1.25rem">
      <button type="button" :class="{ active: area === 'dados' }" @click="switchArea('dados')">
        Dados da imobiliária
      </button>
      <button type="button" :class="{ active: area === 'site' }" @click="switchArea('site')">
        Site público
      </button>
    </div>

    <p v-if="loading" class="card card-pad text-sm">Carregando configurações...</p>
    <section v-else class="card card-pad">
      <Stepper :steps="area === 'dados' ? dataSteps : siteSteps" :current="step" @select="select" />

      <template v-if="area === 'dados'">
        <div v-if="step === 0" class="form-grid">
          <Field label="Nome da imobiliária ou corretor" span="span-8" :error="errors.agencyName">
            <input v-model="settings.agencyName" class="input" maxlength="160" :aria-invalid="Boolean(errors.agencyName)" @input="delete errors.agencyName" />
          </Field>
          <Field label="CRECI" span="span-4" :error="errors.creci">
            <input v-model="settings.creci" class="input" maxlength="40" :aria-invalid="Boolean(errors.creci)" @input="delete errors.creci" />
          </Field>
          <Field label="CPF/CNPJ" span="span-4" :error="errors.document">
            <input v-model="settings.document" class="input" inputmode="numeric" maxlength="18" :aria-invalid="Boolean(errors.document)" @input="settings.document = maskDocument(settings.document); delete errors.document" />
          </Field>
        </div>
        <div v-else-if="step === 1" class="form-grid">
          <Field label="WhatsApp" span="span-4" :error="errors.whatsapp">
            <input v-model="settings.whatsapp" class="input" inputmode="tel" maxlength="20" placeholder="(11) 99999-9999" :aria-invalid="Boolean(errors.whatsapp)" @input="settings.whatsapp = maskPhone(settings.whatsapp); delete errors.whatsapp" />
          </Field>
          <Field label="Telefone" span="span-4" :error="errors.phone">
            <input v-model="settings.phone" class="input" inputmode="tel" maxlength="20" placeholder="(11) 3333-3333" :aria-invalid="Boolean(errors.phone)" @input="settings.phone = maskPhone(settings.phone); delete errors.phone" />
          </Field>
          <Field label="E-mail de contato" span="span-6" :error="errors.email">
            <input v-model="settings.email" class="input" type="email" maxlength="160" :aria-invalid="Boolean(errors.email)" @input="delete errors.email" />
          </Field>
          <Field label="Site" span="span-6" :error="errors.website">
            <input v-model="settings.website" class="input" maxlength="200" placeholder="www.exemplo.com.br" :aria-invalid="Boolean(errors.website)" @input="delete errors.website" />
          </Field>
        </div>
        <div v-else-if="step === 2" class="form-grid">
          <AddressFields :model="settings" :errors="errors" />
        </div>
        <div v-else>
          <dl class="review-list">
            <div class="review-row"><dt>Nome</dt><dd>{{ settings.agencyName }}</dd></div>
            <div class="review-row"><dt>CRECI</dt><dd>{{ settings.creci || 'Não informado' }}</dd></div>
            <div class="review-row"><dt>WhatsApp</dt><dd>{{ settings.whatsapp || 'Não informado' }}</dd></div>
            <div class="review-row"><dt>E-mail</dt><dd>{{ settings.email || 'Não informado' }}</dd></div>
            <div class="review-row"><dt>Endereço</dt><dd>{{ [settings.street, settings.number, settings.district, settings.city, settings.state].filter(Boolean).join(', ') || 'Não informado' }}</dd></div>
          </dl>
        </div>
      </template>

      <template v-else>
        <div v-if="step === 0" class="form-grid">
          <Field label="Tema" span="span-12" :error="errors.theme">
            <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <button
                v-for="theme in THEMES"
                :key="theme.value"
                type="button"
                class="option-card"
                :class="{ selected: appearance.theme === theme.value }"
                @click="appearance.theme = theme.value; delete errors.theme"
              >
                <span>{{ theme.label }}</span>
                <span v-if="appearance.theme === theme.value" class="check" aria-hidden="true">✓</span>
              </button>
            </div>
          </Field>
          <Field label="Cor principal" span="span-6" :error="errors.primaryColor">
            <div class="flex items-center gap-2 flex-wrap">
              <button
                v-for="color in colors"
                :key="color"
                type="button"
                class="w-10 h-10 rounded-lg border"
                :style="{ backgroundColor: color, borderColor: appearance.primaryColor === color ? '#0f172a' : '#cbd5e1', borderWidth: appearance.primaryColor === color ? '3px' : '1px' }"
                :aria-label="`Cor ${color}`"
                @click="appearance.primaryColor = color; delete errors.primaryColor"
              />
              <input v-model="appearance.primaryColor" class="input" style="width: 7rem" maxlength="7" :aria-invalid="Boolean(errors.primaryColor)" @input="delete errors.primaryColor" />
            </div>
          </Field>
          <Field label="Título da capa" span="span-6" :error="errors.heroTitle">
            <input v-model="appearance.heroTitle" class="input" maxlength="120" :aria-invalid="Boolean(errors.heroTitle)" @input="delete errors.heroTitle" />
          </Field>
          <Field label="Subtítulo da capa" span="span-12" :error="errors.heroSubtitle">
            <input v-model="appearance.heroSubtitle" class="input" maxlength="220" :aria-invalid="Boolean(errors.heroSubtitle)" @input="delete errors.heroSubtitle" />
          </Field>
        </div>
        <div v-else-if="step === 1">
          <div v-for="component in components" :key="component.key" class="switch-row">
            <span class="text-sm font-semibold">{{ component.label }}</span>
            <label class="switch">
              <input v-model="appearance[component.key]" type="checkbox" />
              <span class="track" />
            </label>
          </div>
        </div>
        <div v-else>
          <dl class="review-list">
            <div class="review-row"><dt>Tema</dt><dd>{{ themeLabel(appearance.theme) }}</dd></div>
            <div class="review-row"><dt>Cor principal</dt><dd>{{ appearance.primaryColor }}</dd></div>
            <div class="review-row"><dt>Título da capa</dt><dd>{{ appearance.heroTitle || 'Não informado' }}</dd></div>
            <div class="review-row"><dt>Componentes ativos</dt><dd>{{ components.filter((c) => appearance[c.key]).map((c) => c.label).join(', ') || 'Nenhum' }}</dd></div>
          </dl>
        </div>
      </template>

      <div class="form-actions">
        <button v-if="step > 0" type="button" class="btn btn-outline" :disabled="busy" @click="step--">Voltar</button>
        <span v-else />
        <div class="right">
          <button
            v-if="step < (area === 'dados' ? dataSteps.length : siteSteps.length) - 1"
            type="button"
            class="btn btn-primary"
            @click="next"
          >
            Avançar
          </button>
          <button v-else type="button" class="btn btn-primary" :disabled="busy" @click="save">
            {{ busy ? 'Salvando...' : 'Salvar' }}
          </button>
        </div>
      </div>
    </section>
  </main>
</template>
