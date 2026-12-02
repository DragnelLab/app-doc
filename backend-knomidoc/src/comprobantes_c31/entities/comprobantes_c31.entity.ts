import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { C31Beneficiario } from '../../c31-beneficiarios/entities/c31-beneficiario.entity';
import { C31Devengado } from '../../c31-devengados/entities/c31-devengado.entity';
import { C31Preventivo } from '../../c31-preventivos/entities/c31-preventivo.entity';
import { C31Pago } from '../../c31-pagos/entities/c31-pago.entity';
import { BaseAuditoriaEntity } from '../../common/entities/base-auditoria.entity';
import { ActasEntrega } from '../../actas-entrega/entities/actas-entrega.entity';
import { PrestamosNota } from '../../prestamos-nota/entities/prestamos-nota.entity';
import { PrestamosCuaderno } from '../../prestamos-cuaderno/entities/prestamos-cuaderno.entity';
import { C31CarpetasUbicacion } from '../../c31-carpetas-ubicacion/entities/c31-carpetas-ubicacion.entity';

export enum TipoC31 {
  CON_IMPUTACION = 'CON_IMPUTACION',
  SIN_IMPUTACION = 'SIN_IMPUTACION',
}

/**
 * Estado del ciclo y trámite del comprobante:
 *  ELABORADO  -> creado con su numeración y gestión; faltan datos clave.
 *  FIRMADO    -> automático al tener BENEFICIARIOS, DESCRIPCION, FECHA ELABORACION y MONTO TOTAL.
 *  EN_ARCHIVO -> automático al aprobar un acta de entrega que lo incluye.
 *  ARCHIVADO  -> automático cuando está foliado y ubicado físicamente ("Archivado correctamente").
 *  ELIMINADO  -> eliminado en el SIGEP: bloqueado para carpetas y préstamos, se conserva para auditoría.
 *  ANULADO    -> antes o después de llegar a archivo; conserva trazabilidad y ubicación de referencia.
 *  REVERTIDO  -> antes o después de llegar a archivo; en archivo, enlaza al comprobante de reemplazo.
 * La disponibilidad física (prestado, no disponible) es un eje aparte: DisponibilidadC31.
 */
export enum EstadoFisicoC31 {
  ELABORADO = 'ELABORADO',
  FIRMADO = 'FIRMADO',
  EN_ARCHIVO = 'EN_ARCHIVO',
  ARCHIVADO = 'ARCHIVADO',
  ELIMINADO = 'ELIMINADO',
  ANULADO = 'ANULADO',
  REVERTIDO = 'REVERTIDO',
}

export const ESTADOS_FISICO_C31 = Object.values(EstadoFisicoC31);

/** Disponibilidad de custodia en tiempo real. */
export enum DisponibilidadC31 {
  DISPONIBLE = 'DISPONIBLE',
  PRESTADO_CUADERNO = 'PRESTADO_CUADERNO',
  PRESTADO_NOTA = 'PRESTADO_NOTA',
  NO_DISPONIBLE = 'NO_DISPONIBLE',
}

export const DISPONIBILIDAD_LABELS: Record<DisponibilidadC31, string> = {
  [DisponibilidadC31.DISPONIBLE]: 'Disponible',
  [DisponibilidadC31.PRESTADO_CUADERNO]: 'Prestado (cuaderno)',
  [DisponibilidadC31.PRESTADO_NOTA]: 'Prestado (nota)',
  [DisponibilidadC31.NO_DISPONIBLE]: 'No disponible',
};

/** Etiquetas legibles de cada estado (uso en reportes/backoffice). */
export const ESTADO_FISICO_LABELS: Record<EstadoFisicoC31, string> = {
  [EstadoFisicoC31.ELABORADO]: 'Elaborado',
  [EstadoFisicoC31.FIRMADO]: 'Firmado',
  [EstadoFisicoC31.EN_ARCHIVO]: 'En archivo',
  [EstadoFisicoC31.ARCHIVADO]: 'Archivado correctamente',
  [EstadoFisicoC31.ELIMINADO]: 'Eliminado',
  [EstadoFisicoC31.ANULADO]: 'Anulado',
  [EstadoFisicoC31.REVERTIDO]: 'Revertido',
};

/** Estados en los que el comprobante está (o estuvo) bajo custodia de Archivo. */
export const ESTADOS_EN_CUSTODIA: readonly EstadoFisicoC31[] = [
  EstadoFisicoC31.EN_ARCHIVO,
  EstadoFisicoC31.ARCHIVADO,
];

/**
 * Cambios de estado que se piden a mano (PATCH /comprobantes-c31/:id/estado).
 * El sistema hace solo: ELABORADO<->FIRMADO (completitud), EN_ARCHIVO (acta aprobada)
 * y ARCHIVADO (foliado y ubicado).
 */
export const TRANSICIONES_MANUALES: Record<EstadoFisicoC31, EstadoFisicoC31[]> =
  {
    [EstadoFisicoC31.ELABORADO]: [
      EstadoFisicoC31.ANULADO,
      EstadoFisicoC31.REVERTIDO,
      EstadoFisicoC31.ELIMINADO,
    ],
    [EstadoFisicoC31.FIRMADO]: [
      EstadoFisicoC31.ANULADO,
      EstadoFisicoC31.REVERTIDO,
      EstadoFisicoC31.ELIMINADO,
    ],
    [EstadoFisicoC31.EN_ARCHIVO]: [
      EstadoFisicoC31.ANULADO,
      EstadoFisicoC31.REVERTIDO,
      EstadoFisicoC31.ELIMINADO,
    ],
    [EstadoFisicoC31.ARCHIVADO]: [
      EstadoFisicoC31.ANULADO,
      EstadoFisicoC31.REVERTIDO,
      EstadoFisicoC31.ELIMINADO,
    ],
    [EstadoFisicoC31.ANULADO]: [EstadoFisicoC31.ELIMINADO],
    [EstadoFisicoC31.REVERTIDO]: [EstadoFisicoC31.ELIMINADO],
    [EstadoFisicoC31.ELIMINADO]: [],
  };

/**
 * Ubicación física que se asigna automáticamente cuando el archivo recibe el
 * acta de entrega: el comprobante pasa a "En archivo" en "ARCHIVOS CENTRAL GAMSL"
 * hasta que se ubique en su carpeta definitiva.
 */
export const UBICACION_ARCHIVO_DEFAULT = 'ARCHIVOS CENTRAL GAMSL';

@Entity('comprobantes_c31')
export class ComprobantesC31 extends BaseAuditoriaEntity {
  @PrimaryGeneratedColumn('identity')
  id: number | undefined;

  /** Relación "agrupa (lote de ingreso)". */
  @ManyToOne(() => ActasEntrega, (acta) => acta.comprobantesC31, {
    nullable: true,
  })
  @JoinColumn({ name: 'acta_entrega_id' })
  actaEntrega?: ActasEntrega;

  @Column({ name: 'acta_entrega_id', type: 'integer', nullable: true })
  actaEntregaId?: number | null;

  /**
   * Grupo de unión: los comprobantes que en la práctica vienen como uno solo
   * (PREV 3 + PREV 7, PREV + DEV) comparten este identificador. Cada uno
   * conserva su propio registro, monto y beneficiarios. Nulo = sin unir.
   */
  @Index()
  @Column({
    name: 'grupo_union_id',
    type: 'varchar',
    length: 36,
    nullable: true,
  })
  grupoUnionId?: string | null;

  /** Gestión (año): 2021, 2025, 2026... */
  /** Calculado (no se guarda): algún PREV se repite en la gestión, mostrar (COM n). */
  mostrarCompromiso?: boolean;

  @Column({ name: 'gestion', type: 'int' })
  gestion: number | undefined;

  @Column({
    name: 'tipo_c31',
    type: 'varchar',
    length: 20,
    default: TipoC31.CON_IMPUTACION,
  })
  tipoC31: TipoC31 | undefined;

  /** Nulo mientras el comprobante está incompleto (solo registrado con su N°). */
  @Column({
    name: 'monto_total',
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
  })
  montoTotal?: number | null;

  @Column({ name: 'fecha_elaboracion', type: 'date', nullable: true })
  fechaElaboracion?: Date | null;

  @Column({ type: 'text', nullable: true })
  descripcion?: string | null;

  /** Folio individual por comprobante. */
  @Column({ name: 'numero_folio', type: 'varchar', length: 50, nullable: true })
  numeroFolio?: string | null;

  @Column({
    name: 'estado_fisico',
    type: 'varchar',
    length: 20,
    default: EstadoFisicoC31.ELABORADO,
  })
  estadoFisico: EstadoFisicoC31 | undefined;

  @Column({
    name: 'ubicacion_fisica',
    type: 'varchar',
    length: 150,
    nullable: true,
  })
  ubicacionFisica?: string | null;

  /** Detalles del estado físico del comprobante (daños, faltantes, motivo de observación, etc.). */
  @Column({ type: 'text', nullable: true })
  observaciones?: string | null;

  @Column({
    name: 'disponibilidad',
    type: 'varchar',
    length: 20,
    default: DisponibilidadC31.DISPONIBLE,
  })
  disponibilidad: DisponibilidadC31 | undefined;

  /**
   * REVERTIDO en archivo: comprobante nuevo al que pasan los respaldos
   * documentales. Enlaza ambos registros.
   */
  @ManyToOne(() => ComprobantesC31, (c) => c.reemplaza, { nullable: true })
  @JoinColumn({ name: 'reemplazado_por_id' })
  reemplazadoPor?: ComprobantesC31 | null;

  @Column({ name: 'reemplazado_por_id', type: 'integer', nullable: true })
  reemplazadoPorId?: number | null;

  /** Comprobantes revertidos que este comprobante reemplaza. */
  @OneToMany(() => ComprobantesC31, (c) => c.reemplazadoPor)
  reemplaza?: ComprobantesC31[];

  // Un comprobante puede tener varios identificadores preventivo/devengado.
  @OneToMany(() => C31Preventivo, (prev) => prev.comprobante, {
    cascade: true,
  })
  preventivos?: C31Preventivo[];

  @OneToMany(() => C31Devengado, (dev) => dev.comprobante, { cascade: true })
  devengados?: C31Devengado[];

  // Relaciones 1:N
  @OneToMany(() => C31Beneficiario, (ben) => ben.comprobante, { cascade: true })
  beneficiarios: C31Beneficiario[] | undefined;

  /** Pagos del comprobante (cheque o pago electrónico), ligados a un beneficiario. */
  @OneToMany(() => C31Pago, (pago) => pago.comprobante)
  pagos?: C31Pago[];

  @OneToMany(() => PrestamosNota, (p) => p.comprobante)
  prestamosNota?: PrestamosNota[];

  @OneToMany(() => PrestamosCuaderno, (p) => p.comprobante)
  prestamosCuaderno?: PrestamosCuaderno[];

  @OneToMany(() => C31CarpetasUbicacion, (ubic) => ubic.comprobante)
  carpetasUbicacion?: C31CarpetasUbicacion[];
}
