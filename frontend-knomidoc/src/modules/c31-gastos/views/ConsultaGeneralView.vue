<script setup lang="ts">
/**
 * Consulta general de comprobantes: se buscan/filtran como en la selección rápida,
 * se marcan todos los que interesan y se genera un informe de disponibilidad
 * (por estado y por disponibilidad) en pantalla, Excel o PDF.
 * Respeta la gestión elegida en la barra superior.
 */
import { computed, onMounted, ref } from 'vue'
import BaseButton from '@/components/ui/BaseButton.vue'
import MatrizPreventivos from '@/components/shared/MatrizPreventivos.vue'
import { c31Service } from '@/services/c31.service'
import { useGestionStore } from '@/stores/gestion.store'
import { extractApiErrorMessage } from '@/utils/http-error'
import {
  rotuloC31,
  type ComprobanteC31,
  type InformeDisponibilidad,
} from '@/types/c31.types'
import { ESTADO_C31_LABEL, DISPONIBILIDAD_LABEL, bs } from '@/utils/estados'

const gestionStore = useGestionStore()
const gestion = computed(() => gestionStore.seleccionada)

const items = ref<ComprobanteC31[]>([])
const seleccion = ref<Set<number>>(new Set())
const cargando = ref(false)
const error = ref('')
const estadoFiltro = ref('')
const dispFiltro = ref('')
const busca = ref('')
const vista = ref<'lista' | 'matriz'>('lista')

const informe = ref<InformeDisponibilidad | null>(null)
const generando = ref(false)

async function cargar() {
  cargando.value = true
  error.value = ''
  try {
    const todos: ComprobanteC31[] = []
    let page = 1
    for (;;) {
      const r = await c31Service.list({
        gestion: gestion.value || undefined,
        page,
        pageSize: 500,
      })
      todos.push(...r.data)
      if (todos.length >= r.total || r.data.length === 0) break
      page++
    }
    items.value = todos
  } catch (e) {
    error.value = extractApiErrorMessage(e, 'No se pudieron cargar los comprobantes.')
  } finally {
    cargando.value = false
  }
}
onMounted(cargar)

const contar = (clave: 'estadoFisico' | 'disponibilidad') => {
  const m = new Map<string, number>()
  for (const c of items.value) {
    const k = String(c[clave] ?? 'DISPONIBLE')
    m.set(k, (m.get(k) ?? 0) + 1)
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1])
}
const chipsEstado = computed(() =>
  contar('estadoFisico').map(([v, n]) => ({ v, n, label: ESTADO_C31_LABEL[v] ?? v })),
)
const chipsDisp = computed(() =>
  contar('disponibilidad').map(([v, n]) => ({ v, n, label: DISPONIBILIDAD_LABEL[v] ?? v })),
)

const visibles = computed(() => {
  const q = busca.value.trim().toLowerCase()
  return items.value.filter((c) => {
    if (estadoFiltro.value && c.estadoFisico !== estadoFiltro.value) return false
    if (dispFiltro.value && (c.disponibilidad ?? 'DISPONIBLE') !== dispFiltro.value) return false
    if (!q) return true
    return `${rotuloC31(c) ?? ''} ${c.descripcion ?? ''}`.toLowerCase().includes(q)
  })
})
const hayFiltro = computed(() =>
  Boolean(estadoFiltro.value || dispFiltro.value || busca.value.trim()),
)

function marcarVisibles() {
  const s = new Set(seleccion.value)
  for (const c of visibles.value) s.add(Number(c.id))
  seleccion.value = s
  informe.value = null
}
function quitarVisibles() {
  const s = new Set(seleccion.value)
  for (const c of visibles.value) s.delete(Number(c.id))
  seleccion.value = s
  informe.value = null
}
function limpiarSeleccion() {
  seleccion.value = new Set()
  informe.value = null
}
function alternar(c: ComprobanteC31) {
  const s = new Set(seleccion.value)
  const id = Number(c.id)
  if (s.has(id)) s.delete(id)
  else s.add(id)
  seleccion.value = s
  informe.value = null
}
function limpiarFiltros() {
  estadoFiltro.value = ''
  dispFiltro.value = ''
  busca.value = ''
}

const ids = computed(() => [...seleccion.value])

async function generar() {
  generando.value = true
  error.value = ''
  try {
    informe.value = await c31Service.informeDisponibilidad(ids.value)
  } catch (e) {
    error.value = extractApiErrorMessage(e, 'No se pudo generar el informe.')
  } finally {
    generando.value = false
  }
}
async function descargar(formato: 'excel' | 'pdf') {
  error.value = ''
  try {
    await c31Service.descargarInforme(ids.value, formato)
  } catch (e) {
    error.value = extractApiErrorMessage(e, 'No se pudo descargar el informe.')
  }
}

const chipBase = 'rounded-full border px-2.5 py-1 text-xs font-medium'
const chipOn = 'border-seal-600 bg-seal-600 text-white'
const chipOff =
  'border-ink-200 text-ink-600 hover:bg-ink-50 dark:border-white/10 dark:text-ink-300 dark:hover:bg-white/5'
</script>

<template>
  <div class="space-y-4">
    <div>
      <h1 class="text-2xl font-semibold">Consulta general de comprobantes</h1>
      <p class="text-sm text-ink-500 dark:text-ink-300">
        Gestión: <b>{{ gestion || 'todas' }}</b> (se cambia en la barra superior). Filtre, marque los
        comprobantes que busca y genere el informe de disponibilidad.
      </p>
    </div>

    <p v-if="error" class="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{{ error }}</p>
    <p v-if="cargando" class="text-sm text-ink-400">Cargando…</p>

    <template v-else>
      <div class="card space-y-3 p-4">
        <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Estado">
          <span class="mr-1 text-xs font-semibold text-ink-500">Estado:</span>
          <button
            type="button"
            :class="[chipBase, !estadoFiltro ? chipOn : chipOff]"
            @click="estadoFiltro = ''"
          >
            Todos ({{ items.length }})
          </button>
          <button
            v-for="ch in chipsEstado"
            :key="ch.v"
            type="button"
            :class="[chipBase, estadoFiltro === ch.v ? chipOn : chipOff]"
            @click="estadoFiltro = estadoFiltro === ch.v ? '' : ch.v"
          >
            {{ ch.label }} ({{ ch.n }})
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Disponibilidad">
          <span class="mr-1 text-xs font-semibold text-ink-500">Disponibilidad:</span>
          <button
            type="button"
            :class="[chipBase, !dispFiltro ? chipOn : chipOff]"
            @click="dispFiltro = ''"
          >
            Todas
          </button>
          <button
            v-for="ch in chipsDisp"
            :key="ch.v"
            type="button"
            :class="[chipBase, dispFiltro === ch.v ? chipOn : chipOff]"
            @click="dispFiltro = dispFiltro === ch.v ? '' : ch.v"
          >
            {{ ch.label }} ({{ ch.n }})
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <input
            v-model="busca"
            type="search"
            placeholder="Buscar por N° o glosa…"
            class="min-w-0 flex-1 rounded-md border border-ink-200 bg-white px-3 py-1.5 text-sm dark:border-white/10 dark:bg-ink-950 dark:text-ink-100"
          />
          <div
            class="inline-flex overflow-hidden rounded-md border border-ink-200 text-xs dark:border-white/10"
          >
            <button
              v-for="v in ['lista', 'matriz'] as const"
              :key="v"
              type="button"
              class="px-3 py-1.5"
              :class="vista === v ? 'bg-seal-600 text-white' : 'text-ink-600 dark:text-ink-300'"
              @click="vista = v"
            >
              {{ v === 'matriz' ? 'Matriz' : 'Lista' }}
            </button>
          </div>
        </div>
        <div
          class="flex flex-wrap items-center gap-2 rounded-md bg-ink-50 px-3 py-2 text-xs dark:bg-white/5"
        >
          <span class="text-ink-600 dark:text-ink-300">
            {{ hayFiltro ? 'Con este filtro:' : 'Mostrando todo:' }}
            <b>{{ visibles.length }}</b> comprobante(s)
          </span>
          <BaseButton size="sm" :disabled="!visibles.length" @click="marcarVisibles">
            Marcar los {{ visibles.length }}
          </BaseButton>
          <BaseButton size="sm" variant="secondary" :disabled="!seleccion.size" @click="quitarVisibles">
            Quitar estos
          </BaseButton>
          <button v-if="hayFiltro" type="button" class="text-seal-600 hover:underline" @click="limpiarFiltros">
            Quitar filtros
          </button>
        </div>

        <MatrizPreventivos
          v-if="vista === 'matriz' && gestion"
          v-model="seleccion"
          :items="visibles"
          @update:model-value="informe = null"
        />
        <p v-else-if="vista === 'matriz'" class="text-xs text-ink-500">
          La matriz requiere elegir una gestión en la barra superior (los N° se repiten entre
          gestiones).
        </p>
        <div
          v-else
          class="max-h-[28rem] overflow-auto rounded-md border border-ink-100 dark:border-white/10"
        >
          <table class="w-full text-sm">
            <thead class="sticky top-0 bg-ink-50 text-left text-xs uppercase text-ink-500 dark:bg-ink-950">
              <tr>
                <th class="w-8 px-2 py-2" />
                <th class="px-2 py-2">N°</th>
                <th class="px-2 py-2">Estado</th>
                <th class="px-2 py-2">Disponibilidad</th>
                <th class="px-2 py-2">Glosa</th>
                <th class="px-2 py-2 text-right">Monto</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-ink-100 dark:divide-white/10">
              <tr v-if="!visibles.length">
                <td colspan="6" class="px-3 py-5 text-center text-ink-400">
                  Nada coincide con el filtro.
                </td>
              </tr>
              <tr
                v-for="c in visibles"
                :key="c.id"
                class="cursor-pointer hover:bg-ink-50 dark:hover:bg-white/5"
                @click="alternar(c)"
              >
                <td class="px-2 py-1.5">
                  <input type="checkbox" :checked="seleccion.has(Number(c.id))" @click.stop="alternar(c)" />
                </td>
                <td class="whitespace-nowrap px-2 py-1.5 font-mono text-xs font-semibold">
                  {{ rotuloC31(c) ?? '—' }}
                </td>
                <td class="whitespace-nowrap px-2 py-1.5 text-xs">
                  {{ ESTADO_C31_LABEL[c.estadoFisico] ?? c.estadoFisico }}
                </td>
                <td class="whitespace-nowrap px-2 py-1.5 text-xs">
                  {{ DISPONIBILIDAD_LABEL[c.disponibilidad ?? 'DISPONIBLE'] }}
                </td>
                <td class="whitespace-nowrap px-2 py-1.5 text-xs" :title="c.descripcion ?? undefined">
                  {{ c.descripcion }}
                </td>
                <td class="whitespace-nowrap px-2 py-1.5 text-right text-xs tabular-nums">
                  {{ bs(Number(c.montoTotal ?? 0)) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <span class="mr-auto text-sm text-ink-600 dark:text-ink-300">
            <b>{{ seleccion.size }}</b> seleccionado(s)
            <button
              v-if="seleccion.size"
              type="button"
              class="ml-2 text-xs text-seal-600 hover:underline"
              @click="limpiarSeleccion"
            >
              Limpiar selección
            </button>
          </span>
          <BaseButton :disabled="!seleccion.size || generando" @click="generar">
            {{ generando ? 'Generando…' : 'Generar informe' }}
          </BaseButton>
        </div>
      </div>

      <section v-if="informe" class="card space-y-4 p-4" aria-label="Informe de disponibilidad">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="mr-auto text-lg font-semibold">Informe de disponibilidad</h2>
          <BaseButton size="sm" variant="secondary" @click="descargar('excel')">
            <i class="fa-solid fa-file-excel" aria-hidden="true" /> Excel
          </BaseButton>
          <BaseButton size="sm" variant="secondary" @click="descargar('pdf')">
            <i class="fa-solid fa-file-pdf" aria-hidden="true" /> PDF
          </BaseButton>
        </div>

        <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="rounded-md bg-ink-50 p-3 dark:bg-white/5">
            <div class="text-2xl font-semibold">{{ informe.total }}</div>
            <div class="text-xs text-ink-500">Consultados</div>
          </div>
          <div class="rounded-md bg-emerald-50 p-3 dark:bg-emerald-500/10">
            <div class="text-2xl font-semibold text-emerald-700 dark:text-emerald-300">
              {{ informe.disponibles }}
            </div>
            <div class="text-xs text-ink-500">Disponibles para préstamo</div>
          </div>
          <div class="rounded-md bg-amber-50 p-3 dark:bg-amber-500/10">
            <div class="text-2xl font-semibold text-amber-700 dark:text-amber-300">
              {{ informe.total - informe.disponibles }}
            </div>
            <div class="text-xs text-ink-500">No disponibles</div>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <h3 class="mb-1 text-sm font-semibold">Por estado</h3>
            <ul class="space-y-0.5 text-sm">
              <li v-for="e in informe.porEstado" :key="e.estado" class="flex justify-between">
                <span>{{ e.estado }}</span
                ><b class="tabular-nums">{{ e.cantidad }}</b>
              </li>
            </ul>
          </div>
          <div>
            <h3 class="mb-1 text-sm font-semibold">Por disponibilidad</h3>
            <ul class="space-y-0.5 text-sm">
              <li v-for="e in informe.porDisponibilidad" :key="e.disponibilidad" class="flex justify-between">
                <span>{{ e.disponibilidad }}</span
                ><b class="tabular-nums">{{ e.cantidad }}</b>
              </li>
            </ul>
          </div>
        </div>

        <div class="max-h-96 overflow-auto rounded-md border border-ink-100 dark:border-white/10">
          <table class="w-full text-sm">
            <thead class="sticky top-0 bg-ink-50 text-left text-xs uppercase text-ink-500 dark:bg-ink-950">
              <tr>
                <th class="px-2 py-2">Comprobante</th>
                <th class="px-2 py-2">Estado</th>
                <th class="px-2 py-2">Disponibilidad</th>
                <th class="px-2 py-2">Folio</th>
                <th class="px-2 py-2">Situación</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-ink-100 dark:divide-white/10">
              <tr v-for="f in informe.filas" :key="f.id">
                <td class="whitespace-nowrap px-2 py-1.5 font-mono text-xs font-semibold">
                  {{ f.comprobante }}
                </td>
                <td class="whitespace-nowrap px-2 py-1.5 text-xs">{{ f.estado }}</td>
                <td class="whitespace-nowrap px-2 py-1.5 text-xs">{{ f.disponibilidad }}</td>
                <td class="px-2 py-1.5 text-xs">{{ f.folio || '—' }}</td>
                <td
                  class="whitespace-nowrap px-2 py-1.5 text-xs font-medium"
                  :class="
                    f.disponibleParaPrestamo
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-amber-700 dark:text-amber-300'
                  "
                >
                  {{ f.observacion }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
