<script setup lang="ts" generic="T extends Record<string, any>">
import { ref, computed } from 'vue'
import BaseButton from './BaseButton.vue'

export interface DataTableColumn<T> {
  key: keyof T & string
  label: string
  sortable?: boolean
}

interface Props {
  columns: DataTableColumn<T>[]
  rows: T[]
  loading?: boolean
  emptyMessage?: string
  page?: number
  totalPages?: number
  /** Orden resuelto por el servidor (sobre todo el resultado, no solo la página visible) */
  serverSort?: boolean
  sortBy?: string | null
  sortDir?: 'asc' | 'desc'
}

const props = withDefaults(defineProps<Props>(), {
  loading: false,
  emptyMessage: 'No se encontraron registros.',
  page: 1,
  totalPages: 1,
  serverSort: false,
  sortBy: null,
  sortDir: 'asc',
})

const emit = defineEmits<{
  'update:page': [value: number]
  'row-click': [row: T]
  'update:sort': [key: string, dir: 'asc' | 'desc']
}>()

const localKey = ref<string | null>(null)
const localAsc = ref(true)
const sortKey = computed(() => (props.serverSort ? props.sortBy : localKey.value))
const sortAsc = computed(() => (props.serverSort ? props.sortDir === 'asc' : localAsc.value))

function toggleSort(column: DataTableColumn<T>) {
  if (!column.sortable) return
  if (props.serverSort) {
    const asc = sortKey.value === column.key ? !sortAsc.value : true
    emit('update:sort', column.key, asc ? 'asc' : 'desc')
    return
  }
  if (localKey.value === column.key) {
    localAsc.value = !localAsc.value
  } else {
    localKey.value = column.key
    localAsc.value = true
  }
}

const sortedRows = computed(() => {
  if (props.serverSort || !sortKey.value) return props.rows
  const key = sortKey.value
  return [...props.rows].sort((a, b) => {
    const av = a[key]
    const bv = b[key]
    if (av === bv) return 0
    const result = av > bv ? 1 : -1
    return sortAsc.value ? result : -result
  })
})
</script>

<template>
  <div class="card overflow-hidden">
    <div class="overflow-x-auto">
      <table class="w-full border-collapse">
        <thead class="border-b border-ink-100 bg-ink-50/60 dark:border-white/10 dark:bg-ink-950/80">
          <tr>
            <th
              v-for="column in columns"
              :key="column.key"
              class="table-header-cell"
              :class="{ 'select-none': column.sortable }"
              :aria-sort="
                column.sortable && sortKey === column.key
                  ? sortAsc
                    ? 'ascending'
                    : 'descending'
                  : column.sortable
                    ? 'none'
                    : undefined
              "
            >
              <button
                v-if="column.sortable"
                type="button"
                class="inline-flex items-center gap-1 hover:text-seal-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-seal-500 dark:hover:text-seal-300"
                :title="`Ordenar por ${column.label}`"
                @click="toggleSort(column)"
              >
                {{ column.label }}
                <i
                  class="fa-solid text-[10px]"
                  :class="
                    sortKey === column.key
                      ? sortAsc
                        ? 'fa-arrow-up-1-9'
                        : 'fa-arrow-down-9-1'
                      : 'fa-sort opacity-40'
                  "
                  aria-hidden="true"
                />
              </button>
              <span v-else>{{ column.label }}</span>
            </th>
            <th v-if="$slots.actions" class="table-header-cell text-right">Acciones</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-ink-100">
          <tr v-if="loading">
            <td
              :colspan="columns.length + 1"
              class="table-cell py-8 text-center text-ink-400 dark:text-ink-500"
            >
              Cargando registros…
            </td>
          </tr>
          <tr v-else-if="sortedRows.length === 0">
            <td
              :colspan="columns.length + 1"
              class="table-cell py-8 text-center text-ink-400 dark:text-ink-500"
            >
              {{ emptyMessage }}
            </td>
          </tr>
          <tr
            v-for="(row, idx) in sortedRows"
            v-else
            :key="idx"
            class="hover:bg-ink-50/60 dark:hover:bg-ink-900/80"
            @click="emit('row-click', row)"
          >
            <td v-for="column in columns" :key="column.key" class="table-cell dark:bg-ink-950">
              <slot :name="`cell-${column.key}`" :row="row">
                {{ row[column.key] }}
              </slot>
            </td>
            <td v-if="$slots.actions" class="table-cell text-right dark:bg-ink-950" @click.stop>
              <slot name="actions" :row="row" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div
      v-if="totalPages > 1"
      class="flex items-center justify-between border-t border-ink-100 px-4 py-3"
    >
      <span class="text-xs text-ink-400">Página {{ page }} de {{ totalPages }}</span>
      <div class="flex gap-2">
        <BaseButton
          variant="secondary"
          size="sm"
          :disabled="page <= 1"
          @click="emit('update:page', page - 1)"
        >
          Anterior
        </BaseButton>
        <BaseButton
          variant="secondary"
          size="sm"
          :disabled="page >= totalPages"
          @click="emit('update:page', page + 1)"
        >
          Siguiente
        </BaseButton>
      </div>
    </div>
  </div>
</template>
