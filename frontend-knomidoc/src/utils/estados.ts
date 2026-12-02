import type { Disponibilidad, EstadoFisico } from '@/types/common.types'

/** Estados del C31 en el orden del ciclo (informe técnico). */
export const ESTADOS_C31: { value: EstadoFisico; label: string; ayuda: string }[] = [
  {
    value: 'ELABORADO',
    label: 'Elaborado',
    ayuda: 'Creado con su numeración y gestión; faltan beneficiarios, descripción, fecha o monto.',
  },
  {
    value: 'FIRMADO',
    label: 'Firmado',
    ayuda: 'Automático: tiene beneficiarios, descripción, fecha de elaboración y monto total.',
  },
  {
    value: 'EN_ARCHIVO',
    label: 'En archivo',
    ayuda: 'Automático al aprobar el acta de entrega; falta foliar y ubicar.',
  },
  {
    value: 'ARCHIVADO',
    label: 'Archivado correctamente',
    ayuda: 'Automático: revisado, foliado y ubicado físicamente.',
  },
  {
    value: 'ELIMINADO',
    label: 'Eliminado',
    ayuda: 'Eliminado en el SIGEP; bloqueado para carpetas y préstamos, se conserva para auditoría.',
  },
  {
    value: 'ANULADO',
    label: 'Anulado',
    ayuda: 'Antes o después de llegar a archivo; conserva su trazabilidad y ubicación de referencia.',
  },
  {
    value: 'REVERTIDO',
    label: 'Revertido',
    ayuda: 'Se generó un comprobante de reemplazo al que pasan los respaldos documentales.',
  },
]

export const ESTADO_C31_LABEL: Record<string, string> = Object.fromEntries(
  ESTADOS_C31.map((e) => [e.value, e.label]),
)

/** Disponibilidad de custodia (eje aparte del estado). */
export const DISPONIBILIDADES_C31: { value: Disponibilidad; label: string }[] = [
  { value: 'DISPONIBLE', label: 'Disponible' },
  { value: 'PRESTADO_CUADERNO', label: 'Prestado (cuaderno)' },
  { value: 'PRESTADO_NOTA', label: 'Prestado (nota)' },
  { value: 'NO_DISPONIBLE', label: 'No disponible' },
]

export const DISPONIBILIDAD_LABEL: Record<string, string> = Object.fromEntries(
  DISPONIBILIDADES_C31.map((e) => [e.value, e.label]),
)

/** Folio cargado = foliado (el préstamo por nota lo exige). */
export const estaFoliado = (c: { numeroFolio?: string | null }) => !!c.numeroFolio?.trim()

/** Se puede prestar: en archivo, no eliminado y no prestado / no disponible. */
export const esPrestable = (c: {
  estadoFisico: string
  disponibilidad?: string | null
  ubicacionFisica?: string | null
}) => {
  if (c.disponibilidad && c.disponibilidad !== 'DISPONIBLE') return false
  if (c.estadoFisico === 'EN_ARCHIVO' || c.estadoFisico === 'ARCHIVADO') return true
  return (
    (c.estadoFisico === 'ANULADO' || c.estadoFisico === 'REVERTIDO') && !!c.ubicacionFisica?.trim()
  )
}

export const estaPrestado = (d?: string | null) =>
  d === 'PRESTADO_CUADERNO' || d === 'PRESTADO_NOTA'

/** Cambios que puede pedir el usuario (espejo del backend); el resto los hace el sistema. */
export const TRANSICIONES_MANUALES: Record<EstadoFisico, EstadoFisico[]> = {
  ELABORADO: ['ANULADO', 'REVERTIDO', 'ELIMINADO'],
  FIRMADO: ['ANULADO', 'REVERTIDO', 'ELIMINADO'],
  EN_ARCHIVO: ['ANULADO', 'REVERTIDO', 'ELIMINADO'],
  ARCHIVADO: ['ANULADO', 'REVERTIDO', 'ELIMINADO'],
  ANULADO: ['ELIMINADO'],
  REVERTIDO: ['ELIMINADO'],
  ELIMINADO: [],
}

export const ESTADO_ACTA_LABEL: Record<string, string> = {
  BORRADOR: 'Borrador',
  RECIBIDA: 'Recibida',
  ANULADA: 'Anulada',
}

export const TIPO_PAGO_LABEL: Record<string, string> = {
  CHEQUE: 'Cheque',
  ELECTRONICO: 'Pago electrónico',
}

export const ESTADO_PAGO_LABEL: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  PAGADO: 'Pagado',
  ANULADO: 'Anulado',
}

export const bs = (n: number | null | undefined) =>
  new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    Number(n ?? 0),
  )

const dos = (n: number) => String(n).padStart(2, '0')

/** dd/mm/aaaa (día, mes y año; siempre en ese orden) */
export const fechaCorta = (v?: string | null) => {
  if (!v) return '—'
  if (v.length <= 10) {
    const [y, m, d] = v.split('-')
    return y && m && d ? `${d}/${m}/${y}` : '—'
  }
  const f = new Date(v)
  return Number.isNaN(f.getTime())
    ? '—'
    : `${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()}`
}

/** dd/mm/aaaa hh:mm (24 h) */
export const fechaHora = (v?: string | null) => {
  if (!v) return '—'
  const f = new Date(v)
  return Number.isNaN(f.getTime())
    ? '—'
    : `${fechaCorta(v)} ${dos(f.getHours())}:${dos(f.getMinutes())}`
}
