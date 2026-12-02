<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import C31DatosTab from './C31DatosTab.vue'
import C31PagosTab from './C31PagosTab.vue'
import C31SeguimientoTab from './C31SeguimientoTab.vue'
import C31UnionTab from './C31UnionTab.vue'
import { useAuthStore } from '@/stores/auth.store'
import { useC31Store } from '@/stores/c31.store'
import { extractApiErrorMessage } from '@/utils/http-error'
import {
  DISPONIBILIDAD_LABEL,
  ESTADO_C31_LABEL,
  ESTADOS_C31,
  TRANSICIONES_MANUALES,
  bs,
  estaPrestado,
} from '@/utils/estados'
import { c31Service } from '@/services/c31.service'
import { rotuloC31, type C31GrupoMiembro, type ComprobanteC31 } from '@/types/c31.types'
import type { EstadoFisico } from '@/types/common.types'

const props = defineProps<{
  modelValue: boolean
  comprobante: ComprobanteC31 | null
  /** Pestaña con la que se abre */
  tab?: 'datos' | 'pagos' | 'seguimiento' | 'union'
  /** Abre directamente el formulario de anulación (acción del listado) */
  iniciarAnulacion?: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; cambio: [] }>()

const auth = useAuthStore()
const store = useC31Store()

const pestana = ref<'datos' | 'pagos' | 'seguimiento' | 'union'>('datos')
const cambiandoEstado = ref(false)
const nuevoEstado = ref<EstadoFisico | ''>('')
const motivo = ref('')
const errorEstado = ref('')
const guardando = ref(false)
const grupo = ref<C31GrupoMiembro[]>([])
/** "PREV 3 - PREV 5": los comprobantes unidos a este, de un vistazo. */
const unidos = computed(() => grupo.value.map((m) => m.identificador).join(' - '))

// Reversión con reemplazo (comprobante nuevo al que pasan los respaldos)
const busquedaReemplazo = ref('')
const candidatos = ref<ComprobanteC31[]>([])
const reemplazo = ref<ComprobanteC31 | null>(null)
let temporizador: ReturnType<typeof setTimeout> | undefined

// Disponibilidad manual
const cambiandoDisp = ref(false)
const motivoDisp = ref('')

async function cargarGrupo() {
  grupo.value = []
  if (!props.comprobante?.grupoUnionId) return
  try {
    grupo.value = await c31Service.grupo(props.comprobante.id)
  } catch {
    grupo.value = []
  }
}
async function alCambiarUnion() {
  if (props.comprobante) await store.fetchOne(props.comprobante.id)
  await cargarGrupo()
  emit('cambio')
}

const version = ref(0) // fuerza la recarga de las pestañas tras un cambio de estado

watch(
  () => [props.modelValue, props.comprobante?.id],
  () => {
    if (!props.modelValue) return
    pestana.value = props.tab ?? 'datos'
    cargarGrupo()
    cambiandoEstado.value = false
    cambiandoDisp.value = false
    nuevoEstado.value = ''
    motivo.value = ''
    motivoDisp.value = ''
    errorEstado.value = ''
    reemplazo.value = null
    busquedaReemplazo.value = ''
    candidatos.value = []
    const actual = props.comprobante?.estadoFisico
    if (props.iniciarAnulacion && actual && TRANSICIONES_MANUALES[actual]?.includes('ANULADO')) {
      cambiandoEstado.value = true
      nuevoEstado.value = 'ANULADO'
    }
  },
  { immediate: true },
)

const ESTADOS_REMITENTE = ['ELABORADO', 'FIRMADO']
/** Estados finales: el comprobante ya no se edita */
const cerrado = computed(() =>
  ['ELIMINADO', 'ANULADO', 'REVERTIDO'].includes(props.comprobante?.estadoFisico ?? ''),
)
/** Archivo: siempre; remitente: solo mientras el comprobante no pase de Firmado */
const puedeTrabajar = computed(
  () =>
    auth.puedeRegistrarC31 ||
    (auth.esRemitente && ESTADOS_REMITENTE.includes(props.comprobante?.estadoFisico ?? '')),
)
const siguientes = computed(() => {
  const todos = props.comprobante ? TRANSICIONES_MANUALES[props.comprobante.estadoFisico] : []
  return auth.esRemitente ? todos.filter(() => ESTADOS_REMITENTE.includes(props.comprobante?.estadoFisico ?? '')) : todos
})
/** Ya llegó a Archivo (en archivo o archivado): al revertirlo sus respaldos pasan a otro comprobante */
const enArchivo = computed(() =>
  ['EN_ARCHIVO', 'ARCHIVADO'].includes(props.comprobante?.estadoFisico ?? ''),
)
const requiereReemplazo = computed(() => nuevoEstado.value === 'REVERTIDO' && enArchivo.value)
const ayudaActual = computed(
  () => ESTADOS_C31.find((e) => e.value === props.comprobante?.estadoFisico)?.ayuda ?? '',
)
const prestado = computed(() => estaPrestado(props.comprobante?.disponibilidad))
const puedeDisponibilidad = computed(
  () =>
    auth.puedeRegistrarC31 &&
    !auth.esRemitente &&
    !prestado.value &&
    props.comprobante?.estadoFisico !== 'ELIMINADO',
)

const AVISO_SISTEMA: Record<string, string> = {
  FIRMADO: 'Para que pase a “En archivo”, inclúyalo en un acta de entrega y que Archivo la apruebe.',
  EN_ARCHIVO: 'Pasa solo a “Archivado correctamente” cuando esté foliado y ubicado.',
  ARCHIVADO: 'Se puede prestar por cuaderno o por nota (la nota exige que esté foliado).',
}

function buscarReemplazo() {
  clearTimeout(temporizador)
  temporizador = setTimeout(async () => {
    const q = busquedaReemplazo.value.trim()
    if (!q || !props.comprobante) {
      candidatos.value = []
      return
    }
    try {
      const r = await c31Service.list({
        page: 1,
        pageSize: 8,
        search: q,
        gestion: props.comprobante.gestion,
      })
      candidatos.value = r.data.filter(
        (c) =>
          c.id !== props.comprobante?.id &&
          !['ELIMINADO', 'ANULADO', 'REVERTIDO'].includes(c.estadoFisico),
      )
    } catch {
      candidatos.value = []
    }
  }, 300)
}

async function confirmarEstado() {
  if (!props.comprobante || !nuevoEstado.value) return
  if (!motivo.value.trim()) {
    errorEstado.value = 'Indique el motivo.'
    return
  }
  if (requiereReemplazo.value && !reemplazo.value) {
    errorEstado.value = 'Seleccione el comprobante de reemplazo.'
    return
  }
  guardando.value = true
  errorEstado.value = ''
  try {
    await store.cambiarEstado(
      props.comprobante.id,
      nuevoEstado.value,
      motivo.value.trim(),
      reemplazo.value?.id,
    )
    cambiandoEstado.value = false
    nuevoEstado.value = ''
    motivo.value = ''
    reemplazo.value = null
    version.value++
    emit('cambio')
  } catch (err) {
    errorEstado.value = extractApiErrorMessage(err, 'No se pudo cambiar el estado.')
  } finally {
    guardando.value = false
  }
}

async function confirmarDisponibilidad(nueva: 'DISPONIBLE' | 'NO_DISPONIBLE') {
  if (!props.comprobante) return
  if (nueva === 'NO_DISPONIBLE' && !motivoDisp.value.trim()) {
    errorEstado.value = 'Indique cómo se constató que no está disponible.'
    return
  }
  guardando.value = true
  errorEstado.value = ''
  try {
    await store.cambiarDisponibilidad(
      props.comprobante.id,
      nueva,
      motivoDisp.value.trim() || undefined,
    )
    cambiandoDisp.value = false
    motivoDisp.value = ''
    version.value++
    emit('cambio')
  } catch (err) {
    errorEstado.value = extractApiErrorMessage(err, 'No se pudo cambiar la disponibilidad.')
  } finally {
    guardando.value = false
  }
}

const rotulo = (c?: ComprobanteC31 | null) => (c ? (rotuloC31(c) ?? `#${c.id}`) : '')

const TODAS_LAS_PESTANAS = [
  { id: 'datos', label: 'Datos' },
  { id: 'pagos', label: 'Pagos' },
  { id: 'seguimiento', label: 'Seguimiento y ubicación' },
  { id: 'union', label: 'Unión' },
] as const
// El remitente solo ve sus datos y la vinculación (unión)
// Solo lectura: únicamente los datos (incluye folio y ubicación física)
const tabs = computed(() =>
  auth.esSoloUbicacion
    ? TODAS_LAS_PESTANAS.filter((t) => t.id === 'datos')
    : auth.esRemitente
      ? TODAS_LAS_PESTANAS.filter((t) => t.id === 'datos' || t.id === 'union')
      : TODAS_LAS_PESTANAS,
)
</script>

<template>
  <BaseModal
    :model-value="modelValue"
    title="Detalle del comprobante C31"
    size="lg"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <div v-if="comprobante" class="space-y-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="text-lg font-semibold text-ink-900 dark:text-white">
            {{ comprobante.tipoC31 === 'CON_IMPUTACION' ? 'Preventivo' : 'Devengado' }}
            {{ rotuloC31(comprobante) ?? '—' }}
          </p>
          <p class="text-sm text-ink-600 dark:text-ink-300">
            {{
              comprobante.montoTotal ? `Bs ${bs(comprobante.montoTotal)}` : 'Monto sin completar'
            }}
            · Gestión {{ comprobante.gestion }} ·
            {{ comprobante.tipoC31 === 'CON_IMPUTACION' ? 'Con imputación' : 'Sin imputación' }}
          </p>
          <p
            v-if="grupo.length > 1"
            class="mt-1 inline-flex max-w-full items-center gap-1.5 rounded-full bg-seal-50 px-2.5 py-1 text-xs font-semibold text-seal-700 dark:bg-seal-500/10 dark:text-seal-300"
            title="Comprobantes unidos: vienen como un solo documento"
          >
            <i class="fa-solid fa-link" aria-hidden="true" />
            <span class="truncate">{{ unidos }}</span>
          </p>
        </div>
        <div class="flex flex-col items-end gap-1">
          <BaseBadge :estado="comprobante.estadoFisico" />
          <BaseBadge
            v-if="comprobante.disponibilidad"
            :estado="comprobante.disponibilidad"
            :title="DISPONIBILIDAD_LABEL[comprobante.disponibilidad]"
          />
          <button
            type="button"
            class="text-xs font-medium text-seal-600 hover:underline dark:text-seal-300"
            @click="c31Service.fichaPdf(comprobante.id)"
          >
            <i class="fa-solid fa-file-pdf" aria-hidden="true" /> Ficha PDF
          </button>
          <button
            v-if="puedeTrabajar && siguientes.length && !cambiandoEstado"
            type="button"
            class="text-xs font-medium text-seal-600 hover:underline dark:text-seal-300"
            @click="cambiandoEstado = true"
          >
            Anular / revertir / eliminar
          </button>
          <button
            v-if="puedeDisponibilidad && !cambiandoDisp"
            type="button"
            class="text-xs font-medium text-seal-600 hover:underline dark:text-seal-300"
            @click="
              comprobante.disponibilidad === 'NO_DISPONIBLE'
                ? confirmarDisponibilidad('DISPONIBLE')
                : (cambiandoDisp = true)
            "
          >
            {{
              comprobante.disponibilidad === 'NO_DISPONIBLE'
                ? 'Marcar disponible'
                : 'Marcar no disponible'
            }}
          </button>
        </div>
      </div>
      <p class="-mt-2 text-xs text-ink-500">
        {{ ayudaActual }} {{ AVISO_SISTEMA[comprobante.estadoFisico] ?? '' }}
      </p>

      <!-- Enlace de reversión / reemplazo -->
      <p
        v-if="comprobante.reemplazadoPor"
        class="rounded-md bg-orange-50 px-3 py-2 text-xs text-orange-800 dark:bg-orange-400/10 dark:text-orange-200"
      >
        <i class="fa-solid fa-right-left" aria-hidden="true" />
        Revertido: sus respaldos pasaron a
        <strong>{{ rotulo(comprobante.reemplazadoPor) }}</strong> (comprobante de reemplazo).
      </p>
      <p
        v-if="comprobante.reemplaza?.length"
        class="rounded-md bg-sky-50 px-3 py-2 text-xs text-sky-800 dark:bg-sky-400/10 dark:text-sky-200"
      >
        <i class="fa-solid fa-right-left" aria-hidden="true" />
        Reemplaza a
        <strong>{{ comprobante.reemplaza.map((r) => rotulo(r)).join(', ') }}</strong>
        (los respaldos documentales pasaron a este comprobante).
      </p>

      <!-- Marcar no disponible -->
      <div
        v-if="cambiandoDisp"
        class="space-y-3 rounded-md border border-ink-100 bg-ink-50/60 p-3 dark:border-white/10 dark:bg-white/5"
      >
        <p v-if="errorEstado" class="text-sm text-red-600">{{ errorEstado }}</p>
        <label class="mb-1 block text-xs font-semibold text-ink-700 dark:text-ink-200"
          >Cómo se constató que no está disponible (obligatorio)</label
        >
        <input
          v-model="motivoDisp"
          type="text"
          class="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-ink-950 dark:text-ink-100"
          placeholder="Ej: revisión del 01/12, no se ubica en la carpeta"
        />
        <div class="flex justify-end gap-2">
          <BaseButton size="sm" variant="ghost" :disabled="guardando" @click="cambiandoDisp = false"
            >Cancelar</BaseButton
          >
          <BaseButton
            size="sm"
            :loading="guardando"
            @click="confirmarDisponibilidad('NO_DISPONIBLE')"
            >Confirmar</BaseButton
          >
        </div>
      </div>

      <!-- Cambio de estado -->
      <div
        v-if="cambiandoEstado"
        class="space-y-3 rounded-md border border-ink-100 bg-ink-50/60 p-3 dark:border-white/10 dark:bg-white/5"
      >
        <p v-if="errorEstado" class="text-sm text-red-600">{{ errorEstado }}</p>
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label class="mb-1 block text-xs font-semibold text-ink-700 dark:text-ink-200"
              >Nuevo estado</label
            >
            <select
              v-model="nuevoEstado"
              class="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-ink-950 dark:text-ink-100"
            >
              <option value="" disabled>Seleccione…</option>
              <option v-for="e in siguientes" :key="e" :value="e">{{ ESTADO_C31_LABEL[e] }}</option>
            </select>
          </div>
          <div v-if="nuevoEstado">
            <label class="mb-1 block text-xs font-semibold text-ink-700 dark:text-ink-200"
              >Motivo (obligatorio)</label
            >
            <input
              v-model="motivo"
              type="text"
              class="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-ink-950 dark:text-ink-100"
              :placeholder="
                nuevoEstado === 'ELIMINADO'
                  ? 'Ej: eliminado en el SIGEP'
                  : nuevoEstado === 'REVERTIDO'
                    ? 'Ej: se generó un nuevo comprobante por error de imputación'
                    : 'Ej: anulado en el SIGEP por error de imputación'
              "
            />
          </div>
        </div>
        <div v-if="requiereReemplazo" class="space-y-2">
          <label class="block text-xs font-semibold text-ink-700 dark:text-ink-200"
            >Comprobante de reemplazo (misma gestión)</label
          >
          <input
            v-model="busquedaReemplazo"
            type="text"
            class="w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-ink-950 dark:text-ink-100"
            placeholder="Buscar por N° de preventivo / devengado, beneficiario o glosa"
            @input="buscarReemplazo"
          />
          <ul v-if="candidatos.length" class="max-h-40 overflow-auto rounded-md border border-ink-100 dark:border-white/10">
            <li v-for="c in candidatos" :key="c.id">
              <button
                type="button"
                class="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-ink-50 dark:hover:bg-white/5"
                :class="reemplazo?.id === c.id ? 'bg-seal-50 dark:bg-seal-500/10' : ''"
                @click="reemplazo = c"
              >
                <span class="font-medium">{{ rotulo(c) }}</span>
                <span class="truncate text-xs text-ink-500">{{ c.descripcion }}</span>
              </button>
            </li>
          </ul>
          <p v-if="reemplazo" class="text-xs text-emerald-700 dark:text-emerald-300">
            Reemplazo elegido: <strong>{{ rotulo(reemplazo) }}</strong>. Sus respaldos (folio,
            ubicación y carpetas) pasan a ese comprobante y ambos quedan enlazados.
          </p>
        </div>
        <p
          v-if="nuevoEstado === 'ANULADO' || nuevoEstado === 'REVERTIDO' || nuevoEstado === 'ELIMINADO'"
          class="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-400/10 dark:text-amber-200"
          role="status"
        >
          El N° de PREV/DEV y su compromiso <strong>quedan ocupados</strong>: no se pueden volver a
          usar. El registro se conserva con su historial para auditoría<template v-if="enArchivo"
            >, y mantiene su ubicación de referencia</template
          >. Los pagos pendientes se anulan con él.
          <template v-if="nuevoEstado === 'ELIMINADO'">
            Eliminado queda bloqueado para carpetas y préstamos.
          </template>
        </p>
        <div class="flex justify-end gap-2">
          <BaseButton
            size="sm"
            variant="ghost"
            :disabled="guardando"
            @click="cambiandoEstado = false"
            >Cancelar</BaseButton
          >
          <BaseButton
            size="sm"
            :loading="guardando"
            :disabled="!nuevoEstado"
            @click="confirmarEstado"
            >Confirmar</BaseButton
          >
        </div>
      </div>

      <div class="flex gap-1 border-b border-ink-100 dark:border-white/10" role="tablist">
        <button
          v-for="t in tabs"
          :key="t.id"
          type="button"
          role="tab"
          :aria-selected="pestana === t.id"
          class="-mb-px border-b-2 px-3 py-2 text-sm font-medium"
          :class="
            pestana === t.id
              ? 'border-seal-500 text-seal-600 dark:text-seal-300'
              : 'border-transparent text-ink-500 hover:text-ink-800 dark:hover:text-ink-100'
          "
          @click="pestana = t.id"
        >
          {{ t.label }}
        </button>
      </div>

      <C31DatosTab
        v-if="pestana === 'datos'"
        :comprobante="comprobante"
        :puede-editar="puedeTrabajar"
      />
      <C31PagosTab
        v-else-if="pestana === 'pagos'"
        :key="`p${version}`"
        :comprobante-id="Number(comprobante.id)"
        :puede-editar="auth.puedeRegistrarC31 && !cerrado"
      />
      <C31UnionTab
        v-else-if="pestana === 'union'"
        :comprobante="comprobante"
        :puede-editar="puedeTrabajar && !cerrado"
        @cambio="alCambiarUnion"
      />
      <C31SeguimientoTab v-else :key="`s${version}`" :comprobante-id="comprobante.id" />
    </div>
  </BaseModal>
</template>
