<script setup lang="ts">
import FechaInput from '@/components/shared/FechaInput.vue'
import { useAuthStore } from '@/stores/auth.store'
import DevolucionModal from '../components/DevolucionModal.vue'
import IconButton from '@/components/ui/IconButton.vue'
import C31DetailModal from '@/modules/c31-gastos/components/C31DetailModal.vue'
import { c31Service } from '@/services/c31.service'
import { extractApiErrorMessage } from '@/utils/http-error'
import type { ComprobanteC31 } from '@/types/c31.types'
import type { CondicionDevolucion } from '@/types/prestamos.types'
import { computed, onMounted, reactive, ref } from 'vue'
import BaseDataTable, { type DataTableColumn } from '@/components/ui/BaseDataTable.vue'
import BaseBadge from '@/components/ui/BaseBadge.vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import BaseModal from '@/components/ui/BaseModal.vue'
import PrestamoNotaForm from '../components/PrestamoNotaForm.vue'
import NotaEditModal from '../components/NotaEditModal.vue'
import { usePrestamosStore } from '@/stores/prestamos.store'
import { prestamosService } from '@/services/prestamos.service'
import type { PrestamoNota, PrestamoNotaCreatePayload } from '@/types/prestamos.types'
import { rotuloC31 } from '@/types/c31.types'
import { fechaCorta } from '@/utils/estados'
import { useGestionStore } from '@/stores/gestion.store'

const auth = useAuthStore()
const store = usePrestamosStore()
const modalOpen = ref(false)
const saving = ref(false)
const returningId = ref<string | null>(null)

// El backend crea un registro de préstamo por cada comprobante incluido en la nota,
// así que la tabla muestra una fila por comprobante (agrupables visualmente por N° de nota).
const columns: DataTableColumn<PrestamoNota>[] = [
  { key: 'numeroNotaSolicitud', label: 'N° de nota', sortable: true },
  { key: 'institucionSolicitante', label: 'Unidad solicitante' },
  { key: 'funcionarioResponsable', label: 'Funcionario' },
  { key: 'comprobanteId', label: 'Comprobante' },
  { key: 'estadoPrestamo', label: 'Estado' },
  { key: 'devueltoPorNombre', label: 'Devolución' },
]

async function handleSubmit(payload: PrestamoNotaCreatePayload) {
  saving.value = true
  try {
    errorNota.value = ''
    await prestamosService.createNota(payload)
    modalOpen.value = false

    // 1. Validar que exista o asignar un string vacío por seguridad
    const numeroNota = payload.numeroNotaSolicitud ?? ''

    avisoNota.value = numeroNota
    avisoAprobada.value = Boolean(payload.aprobar)
    await store.fetchNotas()

    // Un borrador recién creado se abre directo para revisarlo y previsualizarlo
    // 2. Comprobar que no esté vacío antes de llamar a editarNota
    if (!payload.aprobar && numeroNota) {
      editarNota(numeroNota)
    }
  } catch (err) {
    errorNota.value = extractApiErrorMessage(err, 'No se pudo registrar el préstamo.')
    modalOpen.value = false
  } finally {
    saving.value = false
  }
}
const devolviendo = ref<PrestamoNota | null>(null)
const devolucionOpen = ref(false)

function handleDevolver(row: PrestamoNota) {
  devolviendo.value = row
  devolucionOpen.value = true
}

/** Comprobantes pendientes de la nota (visibles): permite devolución parcial. */
const itemsDevolucion = computed(() => {
  const d = devolviendo.value
  if (!d) return []
  return store.notas
    .filter((n) => n.numeroNotaSolicitud === d.numeroNotaSolicitud && n.estadoPrestamo !== 'DEVUELTO')
    .map((n) => ({ id: Number(n.id), etiqueta: nombreComprobante(n) }))
})

async function confirmarDevolucion(payload: {
  condicion: CondicionDevolucion
  observaciones?: string
  devueltoPorFuncionarioId?: number
  prestamoIds?: number[]
}) {
  if (!devolviendo.value) return
  returningId.value = devolviendo.value.id
  try {
    // Devolución total o parcial (solo los comprobantes marcados)
    await store.devolverNotaCompleta(devolviendo.value.numeroNotaSolicitud, payload)
    devolucionOpen.value = false
  } finally {
    returningId.value = null
  }
}

function nombreComprobante(row: PrestamoNota) {
  return (
    (row.comprobante && rotuloC31(row.comprobante)) ??
    row.comprobante?.numeroFolio ??
    row.comprobanteId
  )
}

const avisoNota = ref('')
const avisoAprobada = ref(false)
const errorNota = ref('')
const detalleOpen = ref(false)
const detalleSel = ref<ComprobanteC31 | null>(null)

async function imprimir(numeroNota: string) {
  errorNota.value = ''
  try {
    await prestamosService.abrirNotaPdf(numeroNota)
  } catch (err) {
    errorNota.value = extractApiErrorMessage(err, 'No se pudo generar el PDF de la nota.')
  }
}

// --- Etapa de edición / aprobación de borradores ---
const editOpen = ref(false)
const notaEnEdicion = ref('')
const filasEnEdicion = computed(() =>
  store.notas.filter((n) => n.numeroNotaSolicitud === notaEnEdicion.value),
)

function editarNota(numeroNota: string) {
  notaEnEdicion.value = numeroNota
  editOpen.value = true
}

async function alCambiarNota() {
  await store.fetchNotas()
  // Si se renombró la nota, se vuelve a localizar por su primer comprobante
  if (!filasEnEdicion.value.length) editOpen.value = false
}

const aprobando = ref('')
async function aprobar(numeroNota: string) {
  if (!confirm(`¿Aprobar la nota ${numeroNota}? Los comprobantes pasarán a "Prestado".`)) return
  aprobando.value = numeroNota
  errorNota.value = ''
  try {
    await prestamosService.aprobarNota(numeroNota)
    avisoNota.value = numeroNota
    avisoAprobada.value = true
    await store.fetchNotas()
  } catch (err) {
    errorNota.value = extractApiErrorMessage(err, 'No se pudo aprobar la nota.')
  } finally {
    aprobando.value = ''
  }
}

async function descartar(numeroNota: string) {
  if (!confirm(`¿Descartar el borrador de la nota ${numeroNota}?`)) return
  errorNota.value = ''
  try {
    await store.descartarBorrador(numeroNota)
  } catch (err) {
    errorNota.value = extractApiErrorMessage(err, 'No se pudo descartar el borrador.')
  }
}

async function verSeguimiento(row: PrestamoNota) {
  detalleSel.value = await c31Service.getById(String(row.comprobanteId))
  detalleOpen.value = true
}

const f = reactive({
  search: '',
  numeroNota: '',
  estadoPrestamo: '',
  institucion: '',
  gestion: useGestionStore().seleccionada,
  fechaDesde: '',
  fechaHasta: '',
  vencidas: '',
})
function filtrar() {
  store.notasFiltros = { ...f }
  store.fetchNotas()
}
function limpiarFiltros() {
  Object.keys(f).forEach((k) => ((f as Record<string, string>)[k] = ''))
  filtrar()
}
const gestiones = computed(() => {
  const y = new Date().getFullYear()
  return Array.from({ length: 6 }, (_, i) => y - i)
})
const campo =
  'rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 dark:border-white/10 dark:bg-ink-950 dark:text-ink-100'
const etiqueta = 'mb-1 block text-xs font-medium text-ink-500'

onMounted(() => {
  store.notasFiltros = {}
  store.fetchNotas()
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h1 class="text-2xl font-semibold">Préstamo — Nota / Oficio Oficial</h1>
        <p class="text-sm text-ink-400">
          Préstamo formal de uno o varios comprobantes mediante una nota de solicitud (ej. Auditoría
          Interna).
        </p>
      </div>
      <BaseButton v-if="!auth.esSoloConsulta" @click="modalOpen = true"
        >+ Registrar solicitud</BaseButton
      >
    </div>

    <div class="space-y-4">
      <p
        v-if="errorNota"
        class="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300"
      >
        {{ errorNota }}
      </p>
      <div
        v-if="avisoNota"
        class="flex flex-wrap items-center justify-between gap-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200"
        role="status"
      >
        <span>{{
          avisoAprobada
            ? 'Préstamo registrado. La nota de remisión está lista para imprimir y firmar.'
            : 'Borrador guardado. Revíselo y apruébelo para que los comprobantes salgan del archivo.'
        }}</span>
        <BaseButton size="sm" @click="imprimir(avisoNota)"
          ><i class="fa-solid fa-print" aria-hidden="true" /> Imprimir nota
          {{ avisoNota }}</BaseButton
        >
      </div>

      <form class="card flex flex-wrap items-end gap-3 p-4" @submit.prevent="filtrar">
        <div class="min-w-[200px] flex-1">
          <label :class="etiqueta" for="n-q">Buscar</label>
          <input
            id="n-q"
            v-model="f.search"
            type="search"
            placeholder="N° de nota, CITE, referencia, funcionario o CI…"
            :class="[campo, 'w-full']"
          />
        </div>
        <div class="w-44">
          <label :class="etiqueta" for="n-num">N° de nota / CITE</label>
          <input
            id="n-num"
            v-model="f.numeroNota"
            type="text"
            placeholder="NP-0012/2026"
            :class="[campo, 'w-full']"
          />
        </div>
        <div class="w-52">
          <label :class="etiqueta" for="n-inst">Unidad solicitante</label>
          <input
            id="n-inst"
            v-model="f.institucion"
            type="text"
            placeholder="Ej: Auditoría"
            :class="[campo, 'w-full']"
          />
        </div>
        <div>
          <label :class="etiqueta" for="n-est">Estado</label>
          <select id="n-est" v-model="f.estadoPrestamo" :class="campo">
            <option value="">Todos</option>
            <option value="BORRADOR">Borrador</option>
            <option value="ENTREGADO">Entregado (prestado)</option>
            <option value="DEVUELTO">Devuelto</option>
          </select>
        </div>
        <div>
          <label :class="etiqueta" for="n-g">Gestión</label>
          <select id="n-g" v-model="f.gestion" :class="campo">
            <option value="">Todas</option>
            <option v-for="g in gestiones" :key="g" :value="g">{{ g }}</option>
          </select>
        </div>
        <div>
          <label :class="etiqueta" for="n-d">Préstamo desde</label>
          <FechaInput id="n-d" v-model="f.fechaDesde" />
        </div>
        <div>
          <label :class="etiqueta" for="n-h">Hasta</label>
          <FechaInput id="n-h" v-model="f.fechaHasta" />
        </div>
        <label class="flex items-center gap-2 pb-2 text-sm text-ink-700 dark:text-ink-200">
          <input v-model="f.vencidas" type="checkbox" true-value="true" false-value="" />
          Solo vencidas
        </label>
        <BaseButton type="submit" size="sm"
          ><i class="fa-solid fa-filter mr-1" aria-hidden="true" /> Filtrar</BaseButton
        >
        <BaseButton type="button" variant="secondary" size="sm" @click="limpiarFiltros"
          >Limpiar</BaseButton
        >
      </form>

      <BaseDataTable
        :columns="columns"
        :rows="store.notas"
        :loading="store.loadingNotas"
        empty-message="Aún no hay préstamos por nota registrados."
      >
        <template #cell-comprobanteId="{ row }">{{ nombreComprobante(row) }}</template>
        <template #cell-funcionarioResponsable="{ row }">
          {{
            row.funcionario
              ? `${row.funcionario.nombres} ${row.funcionario.apellidos}`
              : (row.funcionarioResponsable ?? '—')
          }}
        </template>
        <template #cell-institucionSolicitante="{ row }">{{
          row.institucionSolicitante ?? '—'
        }}</template>
        <template #cell-estadoPrestamo="{ row }"
          ><BaseBadge :estado="row.estadoPrestamo"
        /></template>
        <template #cell-devueltoPorNombre="{ row }">
          <span v-if="row.estadoPrestamo === 'DEVUELTO'" class="text-xs">
            {{ fechaCorta(row.fechaDevolucionReal) }}<br />
            <span class="text-ink-500">
              Devuelto por:
              {{
                row.devueltoPorFuncionario
                  ? `${row.devueltoPorFuncionario.nombres} ${row.devueltoPorFuncionario.apellidos}`
                  : (row.devueltoPorNombre ?? '—')
              }}
            </span>
          </span>
          <span v-else class="text-ink-400">—</span>
        </template>
        <template #actions="{ row }">
          <div class="flex justify-end gap-1">
            <template v-if="row.estadoPrestamo === 'BORRADOR'">
              <IconButton
                v-if="!auth.esSoloConsulta"
                icon="fa-pen-to-square"
                label="Editar y previsualizar nota"
                variant="primary"
                @click="editarNota(row.numeroNotaSolicitud)"
              />
              <IconButton
                v-if="!auth.esSoloConsulta"
                icon="fa-circle-check"
                label="Aprobar y entregar"
                variant="success"
                :loading="aprobando === row.numeroNotaSolicitud"
                @click="aprobar(row.numeroNotaSolicitud)"
              />
              <IconButton
                v-if="!auth.esSoloConsulta"
                icon="fa-trash"
                label="Descartar borrador"
                variant="danger"
                @click="descartar(row.numeroNotaSolicitud)"
              />
            </template>
            <IconButton
              v-else-if="auth.puedeExportar"
              icon="fa-print"
              label="Imprimir nota (PDF)"
              variant="primary"
              @click="imprimir(row.numeroNotaSolicitud)"
            />
            <IconButton
              icon="fa-clock-rotate-left"
              label="Ver seguimiento del comprobante"
              @click="verSeguimiento(row)"
            />
            <IconButton
              v-if="row.estadoPrestamo === 'ENTREGADO' && !auth.esSoloConsulta"
              icon="fa-rotate-left"
              label="Devolver nota completa"
              variant="success"
              :loading="returningId === row.id"
              @click="handleDevolver(row)"
            />
          </div>
        </template>
      </BaseDataTable>

      <BaseModal v-model="modalOpen" title="Registrar préstamo por nota" size="lg">
        <PrestamoNotaForm :saving="saving" @submit="handleSubmit" />
      </BaseModal>
      <NotaEditModal v-model="editOpen" :filas="filasEnEdicion" @cambio="alCambiarNota" />
      <C31DetailModal v-model="detalleOpen" :comprobante="detalleSel" tab="seguimiento" />
      <DevolucionModal
        v-model="devolucionOpen"
        con-quien-devuelve
        sin-verificacion
        :solicitante="devolviendo?.funcionario ?? null"
        :items="itemsDevolucion"
        :saving="returningId !== null"
        @confirm="confirmarDevolucion"
      />
    </div>
  </div>
</template>
