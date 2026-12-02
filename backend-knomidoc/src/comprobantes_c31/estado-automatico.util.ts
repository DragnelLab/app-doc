import { EntityManager } from 'typeorm';
import {
  ComprobantesC31,
  EstadoFisicoC31,
  UBICACION_ARCHIVO_DEFAULT,
} from './entities/comprobantes_c31.entity';
import { C31CarpetasUbicacion } from '../c31-carpetas-ubicacion/entities/c31-carpetas-ubicacion.entity';
import { ActasEntrega } from '../actas-entrega/entities/actas-entrega.entity';
import { registrarCambioEstado } from '../c31-historial/c31-historial.helper';
import { contarUnidadesActa } from '../common/utils/unidades-acta.util';

/** Los cuatro campos clave que hacen pasar un comprobante a FIRMADO. */
export function datosCompletos(c: {
  montoTotal?: number | string | null;
  fechaElaboracion?: Date | string | null;
  descripcion?: string | null;
  beneficiarios?: unknown[] | null;
}): boolean {
  return (
    Number(c.montoTotal) > 0 &&
    !!c.fechaElaboracion &&
    !!c.descripcion?.trim() &&
    (c.beneficiarios?.length ?? 0) > 0
  );
}

/** Foliado = tiene N° de folio. */
export const estaFoliado = (c: { numeroFolio?: string | null }): boolean =>
  !!c.numeroFolio?.trim();

/**
 * Aplica los tránsitos automáticos del informe:
 *  ELABORADO <-> FIRMADO según la completitud de los cuatro campos clave, y
 *  EN_ARCHIVO <-> ARCHIVADO según esté foliado y ubicado físicamente
 *  (N° carpeta / estante / ubicación distinta de la genérica de archivo).
 * Devuelve el estado resultante.
 */
export async function evaluarEstadoAutomatico(
  manager: EntityManager,
  id: number,
  usuarioId?: number | null,
): Promise<EstadoFisicoC31 | undefined> {
  const c = await manager.findOne(ComprobantesC31, {
    where: { id },
    relations: { beneficiarios: true },
  });
  if (!c) return undefined;
  const actual = c.estadoFisico as EstadoFisicoC31;
  let nuevo: EstadoFisicoC31 | undefined;
  let detalle = '';

  if (actual === EstadoFisicoC31.ELABORADO && datosCompletos(c)) {
    nuevo = EstadoFisicoC31.FIRMADO;
    detalle = 'Se completaron beneficiarios, descripción, fecha y monto total';
  } else if (actual === EstadoFisicoC31.FIRMADO && !datosCompletos(c)) {
    nuevo = EstadoFisicoC31.ELABORADO;
    detalle = 'Faltan datos clave: vuelve a Elaborado';
  } else if (
    actual === EstadoFisicoC31.EN_ARCHIVO ||
    actual === EstadoFisicoC31.ARCHIVADO
  ) {
    const enCarpeta =
      (await manager.countBy(C31CarpetasUbicacion, {
        comprobante: { id },
      })) > 0;
    const ubicado =
      enCarpeta ||
      (!!c.ubicacionFisica?.trim() &&
        ![UBICACION_ARCHIVO_DEFAULT, 'ARCHIVOS GAMSL'].includes(
          c.ubicacionFisica.trim().toUpperCase(),
        ));
    const completo = estaFoliado(c) && ubicado;
    if (actual === EstadoFisicoC31.EN_ARCHIVO && completo) {
      nuevo = EstadoFisicoC31.ARCHIVADO;
      detalle = 'Revisado, foliado y ubicado físicamente';
    } else if (actual === EstadoFisicoC31.ARCHIVADO && !completo) {
      nuevo = EstadoFisicoC31.EN_ARCHIVO;
      detalle = 'Perdió su folio o su ubicación física: vuelve a En archivo';
    }
  }
  if (!nuevo) return actual;

  const cambios: Record<string, unknown> = { estadoFisico: nuevo };
  // Un comprobante que deja de estar completo sale de su acta aún en borrador
  const actaId = c.actaEntregaId;
  const sacarDeActa = nuevo === EstadoFisicoC31.ELABORADO && !!actaId;
  if (sacarDeActa) cambios.actaEntregaId = null;
  await manager.update(ComprobantesC31, id, cambios);
  await registrarCambioEstado(manager, {
    comprobanteId: id,
    estadoAnterior: actual,
    estadoNuevo: nuevo,
    origen: 'SISTEMA',
    usuarioId,
    detalle,
  });
  if (sacarDeActa) {
    await manager.update(ActasEntrega, actaId as number, {
      cantidadComprobantes: await contarUnidadesActa(manager, actaId as number),
    });
  }
  return nuevo;
}
