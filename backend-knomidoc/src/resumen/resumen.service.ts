import { Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import {
  ComprobantesC31,
  DisponibilidadC31,
  EstadoFisicoC31,
} from '../comprobantes_c31/entities/comprobantes_c31.entity';
import { Carpeta } from '../carpetas/entities/carpeta.entity';
import { Estante } from '../estantes/entities/estante.entity';
import { Deposito } from '../depositos/entities/deposito.entity';
import { ActasEntrega } from '../actas-entrega/entities/actas-entrega.entity';
import { PrestamosCuaderno } from '../prestamos-cuaderno/entities/prestamos-cuaderno.entity';
import {
  EstadoPrestamoNota,
  PrestamosNota,
} from '../prestamos-nota/entities/prestamos-nota.entity';

export interface ResumenSistema {
  comprobantes: {
    total: number;
    elaborados: number;
    firmados: number;
    enArchivo: number;
    archivados: number;
    eliminados: number;
    /** Prestados activamente (cuaderno o nota), eje de disponibilidad */
    prestados: number;
    anulados: number;
    revertidos: number;
    conImputacion: number;
    sinImputacion: number;
  };
  /** Comprobantes vigentes que aún requieren regularizar su vínculo. */
  regularizacion: {
    sinActa: number;
    sinCarpeta: number;
    total: number;
  };
  archivo: { depositos: number; estantes: number; carpetas: number };
  actas: number;
  prestamosActivos: { cuaderno: number; nota: number };
}

@Injectable()
export class ResumenService {
  constructor(private readonly dataSource: DataSource) {}

  async obtener(gestion?: number): Promise<ResumenSistema> {
    const c31 = this.dataSource.getRepository(ComprobantesC31);
    // Con gestión elegida, todos los conteos se limitan a esa gestión
    const g = gestion ? { gestion } : {};

    const [
      total,
      elaborados,
      firmados,
      enArchivo,
      archivados,
      eliminados,
      prestados,
      anulados,
      revertidos,
      conImputacion,
      sinImputacion,
      sinActa,
      sinCarpeta,
      depositos,
      estantes,
      carpetas,
      actas,
      cuaderno,
      nota,
    ] = await Promise.all([
      c31.countBy(g),
      c31.countBy({ ...g, estadoFisico: EstadoFisicoC31.ELABORADO }),
      c31.countBy({ ...g, estadoFisico: EstadoFisicoC31.FIRMADO }),
      c31.countBy({ ...g, estadoFisico: EstadoFisicoC31.EN_ARCHIVO }),
      c31.countBy({ ...g, estadoFisico: EstadoFisicoC31.ARCHIVADO }),
      c31.countBy({ ...g, estadoFisico: EstadoFisicoC31.ELIMINADO }),
      c31.countBy({
        ...g,
        disponibilidad: In([
          DisponibilidadC31.PRESTADO_CUADERNO,
          DisponibilidadC31.PRESTADO_NOTA,
        ]),
      }),
      c31.countBy({ ...g, estadoFisico: EstadoFisicoC31.ANULADO }),
      c31.countBy({ ...g, estadoFisico: EstadoFisicoC31.REVERTIDO }),
      c31.countBy({ ...g, tipoC31: 'CON_IMPUTACION' as ComprobantesC31['tipoC31'] }),
      c31.countBy({ ...g, tipoC31: 'SIN_IMPUTACION' as ComprobantesC31['tipoC31'] }),
      this.contarSinActa(gestion),
      this.contarSinCarpeta(gestion),
      this.dataSource.getRepository(Deposito).count(),
      this.dataSource.getRepository(Estante).count(),
      this.dataSource.getRepository(Carpeta).count(),
      this.dataSource
        .getRepository(ActasEntrega)
        .createQueryBuilder('a')
        .where(gestion ? 'EXTRACT(YEAR FROM a.fecha_recepcion) = :g' : '1=1', {
          g: gestion,
        })
        .getCount(),
      this.dataSource
        .getRepository(PrestamosCuaderno)
        .count({ where: { devuelto: false, comprobante: g } }),
      this.dataSource
        .getRepository(PrestamosNota)
        .count({
          where: {
            estadoPrestamo: EstadoPrestamoNota.ENTREGADO,
            comprobante: g,
          },
        }),
    ]);

    return {
      comprobantes: {
        total,
        elaborados,
        firmados,
        enArchivo,
        archivados,
        eliminados,
        prestados,
        anulados,
        revertidos,
        conImputacion,
        sinImputacion,
      },
      regularizacion: { sinActa, sinCarpeta, total: sinActa + sinCarpeta },
      archivo: { depositos, estantes, carpetas },
      actas,
      prestamosActivos: { cuaderno, nota },
    };
  }

  /** Firmados que todavía no van en ningún acta de entrega. */
  contarSinActa(gestion?: number): Promise<number> {
    return this.dataSource
      .getRepository(ComprobantesC31)
      .createQueryBuilder('c')
      .where('c.acta_entrega_id IS NULL')
      .andWhere("c.estado_fisico = 'FIRMADO'")
      .andWhere(gestion ? 'c.gestion = :gestion' : '1=1', { gestion })
      .getCount();
  }

  /** En archivo (físicamente guardados) sin ninguna carpeta asignada. */
  contarSinCarpeta(gestion?: number): Promise<number> {
    return this.dataSource
      .getRepository(ComprobantesC31)
      .createQueryBuilder('c')
      .where("c.estado_fisico = 'EN_ARCHIVO'")
      .andWhere(
        `NOT EXISTS (SELECT 1 FROM c31_carpetas_ubicacion u WHERE u.comprobante_id = c.id)`,
      )
      .andWhere(gestion ? 'c.gestion = :gestion' : '1=1', { gestion })
      .getCount();
  }
}
