import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Estados que se piden a mano. ELABORADO/FIRMADO (completitud), EN_ARCHIVO
 * (acta aprobada) y ARCHIVADO (foliado y ubicado) los fija el sistema.
 */
export const ESTADOS_SOLICITABLES = [
  'ANULADO',
  'REVERTIDO',
  'ELIMINADO',
] as const;

const textoOUndefined = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() || undefined : value;

export class CambiarEstadoC31Dto {
  @ApiProperty({ enum: ESTADOS_SOLICITABLES })
  @IsIn([...ESTADOS_SOLICITABLES], {
    message: `El estado debe ser uno de: ${ESTADOS_SOLICITABLES.join(', ')}`,
  })
  readonly estado: string | undefined;

  @ApiPropertyOptional({
    example: 'Eliminado en el SIGEP por error de imputación',
    description: 'Obligatorio',
  })
  @IsOptional()
  @Transform(textoOUndefined)
  @IsString()
  @MaxLength(500)
  readonly motivo?: string;

  @ApiPropertyOptional({
    description:
      'Al revertir un comprobante que ya está en archivo: comprobante nuevo (misma gestión) al que pasan los respaldos',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  readonly reemplazoId?: number;
}

export class CambiarDisponibilidadC31Dto {
  @ApiProperty({ enum: ['DISPONIBLE', 'NO_DISPONIBLE'] })
  @IsIn(['DISPONIBLE', 'NO_DISPONIBLE'])
  readonly disponibilidad: string | undefined;

  @ApiPropertyOptional({
    description: 'Obligatorio al marcar NO_DISPONIBLE (cómo se constató)',
  })
  @IsOptional()
  @Transform(textoOUndefined)
  @IsString()
  @MaxLength(500)
  readonly motivo?: string;
}
