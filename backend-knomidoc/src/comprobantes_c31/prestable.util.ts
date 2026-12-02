import { ConflictException } from '@nestjs/common';
import {
  ComprobantesC31,
  DisponibilidadC31,
  ESTADO_FISICO_LABELS,
  EstadoFisicoC31,
} from './entities/comprobantes_c31.entity';

/**
 * Reglas comunes de préstamo (cuaderno y nota): no se presta un ELIMINADO ni uno
 * ya prestado/no disponible, y debe estar físicamente en Archivo.
 */
export function validarPrestable(c: ComprobantesC31, nombre: string): void {
  const estado = c.estadoFisico as EstadoFisicoC31;
  if (estado === EstadoFisicoC31.ELIMINADO) {
    throw new ConflictException(
      `El comprobante ${nombre} está eliminado: no se puede prestar`,
    );
  }
  if (
    c.disponibilidad === DisponibilidadC31.PRESTADO_CUADERNO ||
    c.disponibilidad === DisponibilidadC31.PRESTADO_NOTA
  ) {
    throw new ConflictException(
      `El comprobante ${nombre} ya se encuentra prestado`,
    );
  }
  if (c.disponibilidad === DisponibilidadC31.NO_DISPONIBLE) {
    throw new ConflictException(
      `El comprobante ${nombre} figura como no disponible`,
    );
  }
  const enArchivo =
    estado === EstadoFisicoC31.EN_ARCHIVO ||
    estado === EstadoFisicoC31.ARCHIVADO ||
    ((estado === EstadoFisicoC31.ANULADO ||
      estado === EstadoFisicoC31.REVERTIDO) &&
      !!c.ubicacionFisica?.trim());
  if (!enArchivo) {
    throw new ConflictException(
      `El comprobante ${nombre} aún no está en archivo (estado actual: ${ESTADO_FISICO_LABELS[estado]})`,
    );
  }
}

/** Foliado = tiene N° de folio. */
export const sinFolio = (c: ComprobantesC31): boolean => !c.numeroFolio?.trim();
