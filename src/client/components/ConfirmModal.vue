<script setup lang="ts">
defineProps<{ title: string; message: string; confirmLabel: string; busy?: boolean }>()
const emit = defineEmits<{ cancel: []; confirm: [] }>()
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('cancel')">
    <div class="modal" role="dialog" aria-modal="true" :aria-label="title">
      <h2>{{ title }}</h2>
      <p>{{ message }}</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" :disabled="busy" @click="emit('cancel')">Cancelar</button>
        <button type="button" class="btn btn-danger" :disabled="busy" @click="emit('confirm')">
          {{ busy ? 'Excluindo...' : confirmLabel }}
        </button>
      </div>
    </div>
  </div>
</template>
