import { EntityManager } from 'typeorm';
import { ComprobantesC31 } from '../../comprobantes_c31/entities/comprobantes_c31.entity';

/**
 * Total de comprobantes entregados de un acta: 1 por cada comprobante individual
 * y 1 por cada grupo unido (legajo físico), para que el total del acta coincida
 * con los legajos que ingresan a archivo.
 */
export async function contarUnidadesActa(
  manager: EntityManager,
  actaId: number,
): Promise<number> {
  const filas = await manager.find(ComprobantesC31, {
    where: { actaEntregaId: actaId },
    select: { id: true, grupoUnionId: true },
  });
  const grupos = new Set<string>();
  let sueltos = 0;
  for (const f of filas) {
    if (f.grupoUnionId) grupos.add(f.grupoUnionId);
    else sueltos++;
  }
  return sueltos + grupos.size;
}
