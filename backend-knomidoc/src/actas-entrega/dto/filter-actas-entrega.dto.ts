import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';

const vacioAUndefined = ({ value }: { value: unknown }): unknown =>
  value === '' ? undefined : value;

export class FilterActasEntregaDto extends PaginationQueryDto {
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

  @ApiPropertyOptional({ enum: ['BORRADOR', 'RECIBIDA', 'ANULADA'] })
  @IsOptional()
  @Transform(vacioAUndefined, { toClassOnly: true })
  @IsIn(['BORRADOR', 'RECIBIDA', 'ANULADA'])
  estado?: string;

  @ApiPropertyOptional({ example: 2026, description: 'Gestión (año de entrega)' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === '' || value === null || value === undefined
      ? undefined
      : Number(value),
  )
  @IsInt()
  gestion?: number;
}
