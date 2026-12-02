<script setup lang="ts">
import { ref, watch, onBeforeUnmount, onMounted } from 'vue'
import { useGestionStore } from '@/stores/gestion.store'
import { c31Service } from '@/services/c31.service'
import { extractApiErrorMessage } from '@/utils/http-error'
import { esPrestable } from '@/utils/estados'
import type { ComprobanteC31 } from '@/types/c31.types'
import { rotuloC31, numeroPreventivoC31, numeroDevengadoC31 } from '@/types/c31.types'

const props = withDefaults(
  defineProps<{
    /** IDs a excluir de los resultados (ya seleccionados en el formulario actual) */
    excludeIds?: (string | number)[]
    /** Excluye comprobantes ya APROBADOS (no se pueden reasignar a una acta) */
    excludeAprobados?: boolean
    /** Excluye comprobantes que ya pertenecen a otra acta de entrega */
    excludeAsignadosAActa?: boolean
    /** ID de la acta actual (si se está editando una), para no excluir sus propios comprobantes */
    actaActualId?: string | number | null
    /** Solo comprobantes archivados correctamente (los únicos que se pueden prestar) */
    soloDisponibles?: boolean
    /** Muestra el filtro por gestión (año) y permite listar todos los de una gestión */
    filtrarGestion?: boolean
    placeholder?: string
  }>(),
  {
    excludeIds: () => [],
    excludeAprobados: false,
    excludeAsignadosAActa: false,
    actaActualId: null,
    soloDisponibles: false,
    filtrarGestion: true,
    placeholder: 'Buscar por N°, glosa o beneficiario…',
  },
)

const emit = defineEmits<{ select: [comprobante: ComprobanteC31] }>()

const search = ref('')
const gestion = ref<number | ''>(useGestionStore().seleccionada)
const gestiones = ref<number[]>([])
const results = ref<ComprobanteC31[]>([])
const loading = ref(false)
const open = ref(false)
const errorMessage = ref('')
let debounceTimer: ReturnType<typeof setTimeout> | undefined

async function runSearch(term: string) {
  loading.value = true
  errorMessage.value = ''
  try {
    const res = await c31Service.list({
      search: term || undefined,
      gestion: gestion.value || undefined,
      pageSize: 20,
      disponibilidad: props.soloDisponibles ? 'DISPONIBLE' : undefined,
    })
    results.value = res.data.filter((c) => {
      if (props.soloDisponibles && !esPrestable(c)) return false
      if (props.excludeIds.some((id) => String(id) === String(c.id))) return false
      if (
        props.excludeAsignadosAActa &&
        c.actaEntregaId &&
        String(c.actaEntregaId) !== String(props.actaActualId ?? '')
      )
        return false
      return true
    })
  } catch (err) {
    errorMessage.value = extractApiErrorMessage(err, 'No se pudo buscar comprobantes.')
    results.value = []
  } finally {
    loading.value = false
  }
}

function programarBusqueda() {
  if (debounceTimer) clearTimeout(debounceTimer)
  const trimmed = search.value.trim()
  // Se busca con 2+ letras, o al elegir una gestión (lista todos los de ese año)
  if (trimmed.length < 2 && !gestion.value) {
    results.value = []
    open.value = false
    return
  }
  open.value = true
  debounceTimer = setTimeout(() => runSearch(trimmed.length >= 2 ? trimmed : ''), 350)
}
watch([search, gestion], programarBusqueda)

onMounted(async () => {
  if (props.filtrarGestion) gestiones.value = await c31Service.listGestiones().catch(() => [])
})

/** Agrega de una vez todos los comprobantes mostrados (selección por gestión). */
function pickAll() {
  const lote = [...results.value]
  lote.forEach((c) => emit('select', c))
  results.value = []
  open.value = false
}

function pick(comprobante: ComprobanteC31) {
  emit('select', comprobante)
  search.value = ''
  results.value = []
  open.value = false
}

function formatMonto(monto: number | null) {
  return new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2 }).format(monto ?? 0)
}

function joinNombres(items: { nombreBeneficiario?: string }[] | undefined) {
  return (
    (items ?? [])
      .map((i) => i.nombreBeneficiario)
      .filter(Boolean)
      .join(', ') || '—'
  )
}

onBeforeUnmount(() => {
  if (debounceTimer) clearTimeout(debounceTimer)
})
</script>

<template>
  <div class="relative">
    <div class="flex gap-2">
      <select
        v-if="filtrarGestion"
        v-model="gestion"
        aria-label="Gestión"
        class="w-28 shrink-0 rounded-md border border-ink-200 bg-white px-2 py-2 text-sm text-ink-900 dark:border-white/10 dark:bg-ink-950 dark:text-ink-100"
      >
        <option value="">Gestión</option>
        <option v-for="g in gestiones" :key="g" :value="g">{{ g }}</option>
      </select>
      <input
        v-model="search"
        type="text"
        :placeholder="placeholder"
        class="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-300 focus:border-ink-400 dark:border-white/10 dark:bg-ink-950 dark:text-ink-100 dark:placeholder:text-ink-500 dark:focus:border-seal-400"
        @focus="open = results.length > 0 || search.trim().length >= 2 || Boolean(gestion)"
      />
    </div>

    <div
      v-if="open"
      class="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-md border border-ink-200 bg-white shadow-lg dark:border-white/10 dark:bg-ink-950"
    >
      <p v-if="loading" class="px-3 py-3 text-sm text-ink-400">Buscando…</p>
      <p v-else-if="errorMessage" class="px-3 py-3 text-sm text-red-600">{{ errorMessage }}</p>
      <p v-else-if="results.length === 0" class="px-3 py-3 text-sm text-ink-400">
        No se encontraron comprobantes que coincidan con la búsqueda.
      </p>
      <button
        v-if="!loading && !errorMessage && results.length > 1"
        type="button"
        class="block w-full border-b border-ink-100 bg-ink-50 px-3 py-2 text-left text-xs font-semibold text-seal-700 hover:bg-seal-50 dark:border-white/10 dark:bg-white/5 dark:text-seal-300"
        @click="pickAll"
      >
        + Agregar los {{ results.length }} comprobantes mostrados
      </button>
      <button
        v-for="comprobante in results"
        v-else
        :key="comprobante.id"
        type="button"
        class="block w-full border-b border-ink-100 px-3 py-2 text-left text-sm last:border-b-0 hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5"
        @click="pick(comprobante)"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="font-medium text-ink-800 dark:text-ink-100">
            Comprobante N°
            {{ rotuloC31(comprobante) ?? comprobante.numeroFolio ?? comprobante.id }}
          </span>
          <span class="whitespace-nowrap text-ink-600 dark:text-ink-300"
            >Bs {{ formatMonto(comprobante.montoTotal) }}</span
          >
        </div>
        <p class="mt-0.5 truncate text-xs text-ink-500 dark:text-ink-400">
          {{ comprobante.descripcion ?? 'Sin descripción (incompleto)' }}
        </p>
        <p class="mt-0.5 text-xs text-ink-400 dark:text-ink-500">
          Prev: {{ numeroPreventivoC31(comprobante) ?? '—' }} · Dev:
          {{ numeroDevengadoC31(comprobante) ?? '—' }} · Beneficiario:
          {{ joinNombres(comprobante.beneficiarios) }}
        </p>
      </button>
    </div>
  </div>
</template>
