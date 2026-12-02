import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
} from 'class-validator';

/** Aprobación de la recepción: todos los comprobantes del acta pasan a EN_ARCHIVO. */
export class AprobarActasEntregaDto {
  @ApiPropertyOptional({
    example: '2026-10-20',
    description: 'Fecha real de recepción',
  })
  @IsOptional()
  @IsDateString()
  readonly fechaRecepcion?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  readonly observaciones?: string;
}

export class ComprobantesActaDto {
  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayNotEmpty()
  @Type(() => Number)
  @IsInt({ each: true })
  readonly comprobanteIds: number[] | undefined;
}
