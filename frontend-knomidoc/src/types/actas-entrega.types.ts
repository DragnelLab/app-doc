import type { ComprobanteC31 } from './c31.types'
import type { Funcionario } from './funcionarios.types'

export type EstadoActa = 'BORRADOR' | 'RECIBIDA' | 'ANULADA'

/** Acta de entrega de comprobantes desde Tesorería (lote de ingreso, relación "agrupa"). */
export interface ActaEntrega {
  id: string
  numeroActa: string
  creadoPor?: { nombreCompleto?: string } | null
  unidadEmisora: string
  responsableEntrega: string
  responsableRecepcion: string
  funcionarioEntregaId?: number | null
  funcionarioRecepcionId?: number | null
  funcionarioEntrega?: Funcionario | null
  funcionarioRecepcion?: Funcionario | null
  cantidadComprobantes: number
  fechaRecepcion: string // ISO date
  observaciones?: string | null
  estado: EstadoActa
  fechaAprobacion?: string | null
  aprobadoPor?: { id: number; nombreCompleto: string } | null
  /** Comprobantes C31 vinculados a esta acta (solo viene poblado al pedir el detalle por id) */
  comprobantesC31?: ComprobanteC31[]
}

export interface ActaEntregaCreatePayload {
  /** Vacío = el sistema asigna el siguiente N° */
  numeroActa?: string
  unidadEmisora?: string
  /** Funcionario del directorio; el nombre se completa en el servidor */
  funcionarioEntregaId?: number
  funcionarioRecepcionId?: number
  /** Solo si no se elige funcionario (p. ej. remitente) */
  responsableEntrega?: string
  responsableRecepcion?: string
  fechaRecepcion: string
  observaciones?: string
  /** Comprobantes ya registrados (Firmado) que se entregan en el acta */
  comprobanteIds?: number[]
}

export type ActaEntregaUpdatePayload = Partial<ActaEntregaCreatePayload>

/** Aprobación de la recepción: todos los comprobantes del acta pasan a EN_ARCHIVO. */
export interface ActaAprobarPayload {
  fechaRecepcion?: string
  observaciones?: string
}
