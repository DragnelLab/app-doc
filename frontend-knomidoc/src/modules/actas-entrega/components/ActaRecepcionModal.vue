<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseInput from '@/components/ui/BaseInput.vue'
import { bs } from '@/utils/estados'
import { rotuloC31 } from '@/types/c31.types'
import type { ActaAprobarPayload, ActaEntrega } from '@/types/actas-entrega.types'

const props = defineProps<{
  modelValue: boolean
  acta: ActaEntrega | null
  saving?: boolean
  serverError?: string
}>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  confirm: [payload: ActaAprobarPayload]
}>()

const fechaRecepcion = ref('')
const items = computed(() => props.acta?.comprobantesC31 ?? [])

/** Total entregado: 1 por comprobante individual y 1 por cada grupo unido (legajo físico). */
const totalEntregados = computed(
  () =>
    items.value.filter((c) => !c.grupoUnionId).length +
    new Set(items.value.map((c) => c.grupoUnionId).filter(Boolean)).size,
)

watch(
  () => [props.modelValue, props.acta],
  () => {
    if (!props.modelValue) return
    fechaRecepcion.value = new Date().toISOString().slice(0, 10)
  },
  { immediate: true },
)

function confirmar() {
  emit('confirm', { fechaRecepcion: fechaRecepcion.value || undefined })
}
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    :title="`Recibir acta ${acta?.numeroActa ?? ''}`"
    size="lg"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="space-y-4 text-sm">
      <p class="text-ink-600 dark:text-ink-300">
        Verifique físicamente los comprobantes. Al aprobar, <strong>todos</strong> pasan a
        <strong>En archivo</strong>. Si alguno no corresponde, quítelo del acta antes de aprobar.
      </p>
      <p
        v-if="serverError"
        class="rounded-md bg-red-50 px-3 py-2 text-red-700 dark:bg-red-950/40 dark:text-red-300"
      >
        {{ serverError }}
      </p>

      <BaseInput v-model="fechaRecepcion" type="date" label="Fecha de recepción" class="max-w-xs" />

      <ul class="space-y-2">
        <li
          v-for="c in items"
          :key="c.id"
          class="rounded-md border border-ink-100 p-3 dark:border-white/10"
        >
          <p class="font-medium text-ink-900 dark:text-white">
            {{ c.rotuloGrupo ?? rotuloC31(c) ?? c.id }} · Bs {{ bs(c.montoTotal) }}
          </p>
          <p class="text-xs text-ink-500">
            {{ (c.beneficiarios ?? []).map((b) => b.nombreBeneficiario).join(', ') }}
          </p>
        </li>
      </ul>
      <p class="text-xs text-ink-600 dark:text-ink-300">
        Total comprobantes entregados: <strong>{{ totalEntregados }}</strong> (cada grupo unido
        cuenta como 1).
      </p>
    </div>
    <template #footer>
      <BaseButton variant="secondary" @click="emit('update:modelValue', false)"
        >Cancelar</BaseButton
      >
      <BaseButton :loading="saving" @click="confirmar">Aprobar recepción</BaseButton>
    </template>
  </BaseModal>
</template>
