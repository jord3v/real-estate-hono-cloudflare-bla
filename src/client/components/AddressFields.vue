<script setup lang="ts">
import { ref } from 'vue'
import { api, ApiError } from '../api'
import { digits, maskCep } from '../utils'
import type { AgencySettings } from '../../shared/types'
import Field from './Field.vue'

const props = defineProps<{
  model: AgencySettings
  errors: Record<string, string>
  prefix?: string
}>()

const searching = ref(false)

function errorFor(field: string): string | undefined {
  return props.errors[props.prefix ? `${props.prefix}.${field}` : field] ?? props.errors[field]
}

function clear(field: string) {
  delete props.errors[field]
  if (props.prefix) delete props.errors[`${props.prefix}.${field}`]
}

async function lookupCep() {
  const cep = digits(props.model.zipCode)
  if (cep.length !== 8) {
    props.errors[props.prefix ? `${props.prefix}.zipCode` : 'zipCode'] = 'Informe um CEP válido.'
    return
  }
  searching.value = true
  try {
    const data = await api<{
      zipCode: string
      street: string
      complement: string
      district: string
      city: string
      state: string
    }>(`/api/cep/${cep}`)
    props.model.zipCode = data.zipCode
    props.model.street = data.street
    if (data.complement) props.model.complement = data.complement
    props.model.district = data.district
    props.model.city = data.city
    props.model.state = data.state
    clear('zipCode')
  } catch (error) {
    const message = error instanceof ApiError ? error.message : 'Não foi possível buscar o CEP agora.'
    props.errors[props.prefix ? `${props.prefix}.zipCode` : 'zipCode'] = message
  } finally {
    searching.value = false
  }
}
</script>

<template>
  <Field label="CEP" span="span-3" :error="errorFor('zipCode')">
    <div class="flex gap-2">
      <input
        v-model="model.zipCode"
        class="input"
        inputmode="numeric"
        maxlength="9"
        placeholder="00000-000"
        :aria-invalid="Boolean(errorFor('zipCode'))"
        @input="model.zipCode = maskCep(model.zipCode); clear('zipCode')"
        @blur="digits(model.zipCode).length === 8 && lookupCep()"
      />
      <button type="button" class="btn btn-outline" :disabled="searching" @click="lookupCep">
        {{ searching ? 'Buscando...' : 'Buscar' }}
      </button>
    </div>
  </Field>
  <Field label="Endereço" span="span-9" :error="errorFor('street')">
    <input v-model="model.street" class="input" maxlength="200" :aria-invalid="Boolean(errorFor('street'))" @input="clear('street')" />
  </Field>
  <Field label="Número" span="span-3" :error="errorFor('number')">
    <input v-model="model.number" class="input" maxlength="20" :aria-invalid="Boolean(errorFor('number'))" @input="clear('number')" />
  </Field>
  <Field label="Complemento" span="span-9" :error="errorFor('complement')">
    <input v-model="model.complement" class="input" maxlength="100" :aria-invalid="Boolean(errorFor('complement'))" @input="clear('complement')" />
  </Field>
  <Field label="Bairro" span="span-5" :error="errorFor('district')">
    <input v-model="model.district" class="input" maxlength="120" :aria-invalid="Boolean(errorFor('district'))" @input="clear('district')" />
  </Field>
  <Field label="Cidade" span="span-5" :error="errorFor('city')">
    <input v-model="model.city" class="input" maxlength="120" :aria-invalid="Boolean(errorFor('city'))" @input="clear('city')" />
  </Field>
  <Field label="Estado" span="span-2" :error="errorFor('state')">
    <input
      v-model="model.state"
      class="input uppercase"
      maxlength="2"
      placeholder="SP"
      :aria-invalid="Boolean(errorFor('state'))"
      @input="model.state = model.state.toUpperCase().replace(/[^A-Z]/g, ''); clear('state')"
    />
  </Field>
</template>
