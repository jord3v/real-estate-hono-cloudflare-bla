<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api } from '../api'
import { digits } from '../utils'
import {
  DEFAULT_APPEARANCE,
  EMPTY_SETTINGS,
  type AgencySettings,
  type SiteAppearance
} from '../../shared/types'

const settings = ref<AgencySettings>({ ...EMPTY_SETTINGS })
const appearance = ref<SiteAppearance>({ ...DEFAULT_APPEARANCE })
const loading = ref(true)

const whatsappLink = computed(() => {
  const number = digits(settings.value.whatsapp)
  if (!number) return ''
  const full = number.startsWith('55') ? number : `55${number}`
  return `https://wa.me/${full}`
})

const address = computed(() =>
  [settings.value.street, settings.value.number, settings.value.district, settings.value.city, settings.value.state]
    .filter(Boolean)
    .join(', ')
)

onMounted(async () => {
  try {
    const data = await api<{ settings: AgencySettings; appearance: SiteAppearance }>('/api/public/site')
    settings.value = data.settings
    appearance.value = data.appearance
    document.title = settings.value.agencyName || 'Painel Imobiliário'
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="min-h-screen bg-white" :data-theme="appearance.theme">
    <header class="border-b border-slate-200">
      <div class="page flex items-center justify-between gap-4" style="padding-top: 1rem; padding-bottom: 1rem">
        <strong class="text-lg" style="overflow-wrap: anywhere">
          {{ settings.agencyName || 'Painel Imobiliário' }}
        </strong>
        <nav class="flex items-center gap-2 flex-wrap">
          <a v-if="appearance.showWhatsapp && whatsappLink" class="btn" style="background: #25d366; color: #fff" :href="whatsappLink" target="_blank" rel="noopener">
            WhatsApp
          </a>
          <RouterLink class="btn btn-outline" to="/login">Área do corretor</RouterLink>
        </nav>
      </div>
    </header>

    <main class="page">
      <p v-if="loading" class="text-sm text-slate-500">Carregando...</p>
      <template v-else>
        <section style="padding: 2.5rem 0 2rem">
          <h1 class="font-bold" style="font-size: clamp(1.75rem, 5vw, 2.75rem); line-height: 1.15; margin: 0 0 1rem; max-width: 44rem">
            {{ appearance.heroTitle || settings.agencyName || 'Encontre seu próximo imóvel' }}
          </h1>
          <p v-if="appearance.heroSubtitle" class="text-slate-600" style="font-size: 1.125rem; margin: 0; max-width: 40rem">
            {{ appearance.heroSubtitle }}
          </p>
          <div class="flex gap-2 flex-wrap" style="margin-top: 1.5rem">
            <a
              v-if="appearance.showWhatsapp && whatsappLink"
              class="btn"
              style="background: #25d366; color: #fff"
              :href="whatsappLink"
              target="_blank"
              rel="noopener"
            >
              Falar no WhatsApp
            </a>
            <a
              v-if="settings.email"
              class="btn"
              :style="{ backgroundColor: appearance.primaryColor, color: '#fff' }"
              :href="`mailto:${settings.email}`"
            >
              Enviar e-mail
            </a>
          </div>
        </section>

        <section class="card card-pad">
          <h2 class="font-bold" style="margin: 0 0 1rem; font-size: 1.125rem">Contato</h2>
          <dl class="review-list">
            <div v-if="settings.whatsapp" class="review-row"><dt>WhatsApp</dt><dd>{{ settings.whatsapp }}</dd></div>
            <div v-if="settings.phone" class="review-row"><dt>Telefone</dt><dd>{{ settings.phone }}</dd></div>
            <div v-if="settings.email" class="review-row"><dt>E-mail</dt><dd>{{ settings.email }}</dd></div>
            <div v-if="address" class="review-row"><dt>Endereço</dt><dd>{{ address }}</dd></div>
            <div v-if="settings.creci" class="review-row"><dt>CRECI</dt><dd>{{ settings.creci }}</dd></div>
          </dl>
          <p v-if="!settings.whatsapp && !settings.phone && !settings.email" class="text-sm text-slate-500" style="margin: 0">
            Os dados de contato ainda não foram informados.
          </p>
        </section>
      </template>
    </main>

    <footer class="border-t border-slate-200">
      <div class="page text-sm text-slate-500" style="padding-top: 1rem; padding-bottom: 1rem">
        {{ settings.agencyName || 'Painel Imobiliário' }}
        <span v-if="settings.creci"> — CRECI {{ settings.creci }}</span>
      </div>
    </footer>
  </div>
</template>
