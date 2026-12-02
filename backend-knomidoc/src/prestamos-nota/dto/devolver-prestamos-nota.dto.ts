import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
} from 'class-validator';

const vacioAUndefined = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class DevolverPrestamosNotaDto {
  @ApiPropertyOptional({
    example: '2026-08-15',
    description: 'Si no se indica, se usa la fecha de hoy',
  })
  @IsOptional()
  @Transform(vacioAUndefined)
  @IsDateString({}, { message: 'La fecha de devolución debe ser válida' })
  readonly fechaDevolucionReal?: string;

  @ApiPropertyOptional({ example: 'Se devuelve con una hoja faltante' })
  @IsOptional()
  @Transform(vacioAUndefined)
  @IsString()
  readonly observaciones?: string;

  @ApiPropertyOptional({
    enum: ['CONFORME', 'CON_NOVEDAD'],
    default: 'CONFORME',
    description: 'Estado en que vuelve el comprobante',
  })
  @IsOptional()
  @IsIn(['CONFORME', 'CON_NOVEDAD'])
  readonly condicion?: string;

  @ApiPropertyOptional({
    type: [Number],
    description:
      'Devolución parcial: solo estos préstamos del lote/nota. Si se omite se devuelven todos los pendientes.',
  })
  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  readonly prestamoIds?: number[];

  @ApiPropertyOptional({
    description:
      'Funcionario que entrega físicamente los comprobantes al retornar (por defecto, el solicitante de la nota; puede ser otra persona de la misma área/comisión)',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  readonly devueltoPorFuncionarioId?: number;
}
