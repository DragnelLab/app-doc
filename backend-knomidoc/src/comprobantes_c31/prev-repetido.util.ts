import { EntityManager } from 'typeorm';
import { ComprobantesC31 } from './entities/comprobantes_c31.entity';

/**
 * Marca (`mostrarCompromiso`) los comprobantes cuyo N° de PREV se repite en otro
 * comprobante de la misma gestión (mismo PREV con distinto compromiso), para que
 * el rótulo muestre "PREV 1(1)" y "PREV 1(2)". Si el PREV es único no se agrega.
 */
export async function marcarCompromisoRepetido(
  manager: EntityManager,
  comprobantes: (ComprobantesC31 | null | undefined)[],
): Promise<void> {
  const lista = comprobantes.filter((c): c is ComprobantesC31 => Boolean(c));
  const ids = [...new Set(lista.map((c) => Number(c.id)))];
  if (!ids.length) return;
  const filas: { id: string | number }[] = await manager.query(
    `SELECT DISTINCT p.comprobante_id AS id
       FROM c31_preventivos p
       JOIN comprobantes_c31 c ON c.id = p.comprobante_id
      WHERE p.comprobante_id = ANY($1::int[])
        AND EXISTS (
          SELECT 1 FROM c31_preventivos p2
            JOIN comprobantes_c31 c2 ON c2.id = p2.comprobante_id
           WHERE p2.numero_preventivo = p.numero_preventivo
             AND c2.gestion = c.gestion
             AND p2.comprobante_id <> p.comprobante_id
             AND c2.estado_fisico <> 'ELIMINADO')`,
    [ids],
  );
  const repetidos = new Set(filas.map((f) => Number(f.id)));
  for (const c of lista) c.mostrarCompromiso = repetidos.has(Number(c.id));
}
