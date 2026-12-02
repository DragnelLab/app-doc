import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { Type, Transform } from 'class-transformer';
import {
  DisponibilidadC31,
  ESTADOS_FISICO_C31,
} from '../entities/comprobantes_c31.entity';

const ESTADOS_FISICO: string[] = ESTADOS_FISICO_C31;
const DISPONIBILIDADES: string[] = Object.values(DisponibilidadC31);
const TIPOS_C31 = ['CON_IMPUTACION', 'SIN_IMPUTACION'];

export const ORDENES_LISTADO = [
  'numero',
  'fecha',
  'monto',
  'estado',
  'gestion',
  'creacion',
] as const;
export type OrdenListadoC31 = (typeof ORDENES_LISTADO)[number];

const vacioAUndefined = ({ value }: { value: unknown }): unknown =>
  value === '' ? undefined : value;

const numeroOUndefined = ({ value }: { value: unknown }): unknown =>
  value === '' || value === null || value === undefined
    ? undefined
    : Number(value);

/** Acepta true/false como booleano o como texto de la query string. */
const textoABooleano = ({ value }: { value: unknown }): unknown => {
  if (value === 'true' || value === true) return true;
  if (value === 'false' || value === false) return false;
  return undefined;
};

export class FilterComprobantesC31Dto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ESTADOS_FISICO })
  @IsOptional()
  @Transform(vacioAUndefined, { toClassOnly: true })
  @IsIn(ESTADOS_FISICO)
  estadoFisico?: string;

  @ApiPropertyOptional({ enum: TIPOS_C31 })
  @IsOptional()
  @Transform(vacioAUndefined, { toClassOnly: true })
  @IsIn(TIPOS_C31)
  tipoC31?: string;

  @ApiPropertyOptional({ example: '2026-01-01' })
  @IsOptional()
  @Transform(vacioAUndefined, { toClassOnly: true })
  @IsString()
  fechaDesde?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Transform(vacioAUndefined, { toClassOnly: true })
  @IsString()
  fechaHasta?: string;

  @ApiPropertyOptional({
    example: 2026,
    description: 'Filtra por gestión (año) del comprobante',
  })
  @IsOptional()
  @Transform(numeroOUndefined, { toClassOnly: true })
  @Type(() => Number)
  @IsInt()
  gestion?: number;

  @ApiPropertyOptional({ description: 'Filtra por acta de entrega (lote)' })
  @IsOptional()
  @Transform(numeroOUndefined, { toClassOnly: true })
  @Type(() => Number)
  @IsInt()
  actaEntregaId?: number;

  @ApiPropertyOptional({
    description:
      'true = solo comprobantes firmados (En revisión) que aún no están en un acta de entrega',
  })
  @IsOptional()
  @Transform(textoABooleano, { toClassOnly: true })
  @IsBoolean()
  sinActa?: boolean;

  @ApiPropertyOptional({
    description:
      'true = oculta los comprobantes que ya fueron enviados en un acta de entrega',
  })
  @IsOptional()
  @Transform(textoABooleano, { toClassOnly: true })
  @IsBoolean()
  sinEnviar?: boolean;

  @ApiPropertyOptional({
    description:
      'true = solo comprobantes en archivo que aún no tienen carpeta asignada',
  })
  @IsOptional()
  @Transform(textoABooleano, { toClassOnly: true })
  @IsBoolean()
  sinCarpeta?: boolean;

  @ApiPropertyOptional({
    example: 'combustible',
    description:
      'Búsqueda por DETALLE / GLOSA del comprobante (ILIKE sobre `descripcion`). Se combina siempre con la gestión.',
  })
  @IsOptional()
  @Transform(vacioAUndefined, { toClassOnly: true })
  @IsString()
  detalle?: string;

  @ApiPropertyOptional({ description: 'Beneficiario del directorio' })
  @IsOptional()
  @Transform(({ value }): unknown => (value === '' ? undefined : value), {
    toClassOnly: true,
  })
  @Type(() => Number)
  @IsInt()
  beneficiarioId?: number;

  @ApiPropertyOptional({
    example: '1234',
    description:
      'N° de preventivo (o de devengado en los sin imputación). Coincidencia exacta; junto con `numeroCompromiso` se exige en el mismo preventivo.',
  })
  @IsOptional()
  @Transform(vacioAUndefined, { toClassOnly: true })
  @IsString()
  numeroPreventivo?: string;

  @ApiPropertyOptional({
    example: 2,
    description:
      'N° de compromiso (solo gasto con imputación). Coincidencia exacta.',
  })
  @IsOptional()
  @Transform(numeroOUndefined, { toClassOnly: true })
  @Type(() => Number)
  @IsInt()
  numeroCompromiso?: number;

  @ApiPropertyOptional({
    enum: ORDENES_LISTADO,
    description:
      'Campo de orden del listado. `numero` ordena por el N° de PREV/DEV como número (2 antes que 10) y luego por compromiso; el sentido lo da `order`.',
  })
  @IsOptional()
  @Transform(vacioAUndefined, { toClassOnly: true })
  @IsIn(ORDENES_LISTADO)
  ordenarPor?: OrdenListadoC31;

  @ApiPropertyOptional({ description: 'Depósito donde está archivado' })
  @IsOptional()
  @Transform(numeroOUndefined, { toClassOnly: true })
  @Type(() => Number)
  @IsInt()
  depositoId?: number;

  @ApiPropertyOptional({ description: 'Estante donde está archivado' })
  @IsOptional()
  @Transform(numeroOUndefined, { toClassOnly: true })
  @Type(() => Number)
  @IsInt()
  estanteId?: number;

  @ApiPropertyOptional({ description: 'Carpeta donde está archivado' })
  @IsOptional()
  @Transform(numeroOUndefined, { toClassOnly: true })
  @Type(() => Number)
  @IsInt()
  carpetaId?: number;

  @ApiPropertyOptional({ enum: DISPONIBILIDADES })
  @IsOptional()
  @Transform(vacioAUndefined, { toClassOnly: true })
  @IsIn(DISPONIBILIDADES)
  disponibilidad?: string;
}
