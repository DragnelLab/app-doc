import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import {
  ComprobantesC31,
  DISPONIBILIDAD_LABELS,
  DisponibilidadC31,
  ESTADO_FISICO_LABELS,
  ESTADOS_EN_CUSTODIA,
  EstadoFisicoC31,
} from './entities/comprobantes_c31.entity';
import { marcarCompromisoRepetido } from './prev-repetido.util';
import { rotuloC31 } from '../common/utils/identificador-c31.util';

export interface FilaInforme {
  id: number;
  comprobante: string;
  gestion: number;
  descripcion: string;
  monto: number;
  estado: string;
  disponibilidad: string;
  folio: string;
  ubicacion: string;
  /** En archivo/archivado y sin préstamo activo: se puede entregar ya. */
  disponibleParaPrestamo: boolean;
  observacion: string;
}

export interface InformeDisponibilidad {
  total: number;
  disponibles: number;
  porEstado: { estado: string; cantidad: number }[];
  porDisponibilidad: { disponibilidad: string; cantidad: number }[];
  filas: FilaInforme[];
}

const MAX_IDS = 5000;

@Injectable()
export class InformeDisponibilidadService {
  constructor(
    @InjectRepository(ComprobantesC31)
    private readonly repo: Repository<ComprobantesC31>,
  ) {}

  async generar(ids: number[]): Promise<InformeDisponibilidad> {
    const unicos = [...new Set(ids)].filter((n) => Number.isInteger(n));
    if (!unicos.length)
      throw new BadRequestException('Seleccione al menos un comprobante');
    if (unicos.length > MAX_IDS)
      throw new BadRequestException(
        `Máximo ${MAX_IDS} comprobantes por informe`,
      );

    const lista = await this.repo.find({
      where: { id: In(unicos) },
      relations: { preventivos: true, devengados: true },
    });
    await marcarCompromisoRepetido(this.repo.manager, lista);
    lista.sort(
      (a, b) =>
        (a.gestion ?? 0) - (b.gestion ?? 0) ||
        String(rotuloC31(a)).localeCompare(String(rotuloC31(b)), 'es', {
          numeric: true,
        }),
    );

    const porEstado = new Map<string, number>();
    const porDisp = new Map<string, number>();
    const filas = lista.map<FilaInforme>((c) => {
      const enCustodia =
        c.estadoFisico !== undefined &&
        ESTADOS_EN_CUSTODIA.includes(c.estadoFisico);
      const disponibleParaPrestamo =
        enCustodia && c.disponibilidad === DisponibilidadC31.DISPONIBLE;
      const estado =
        c.estadoFisico == null
          ? 'Sin estado'
          : (ESTADO_FISICO_LABELS[c.estadoFisico] ?? c.estadoFisico);
      const disp = !enCustodia
        ? 'Fuera de custodia'
        : c.disponibilidad != null
          ? (DISPONIBILIDAD_LABELS[c.disponibilidad] ?? c.disponibilidad)
          : 'Sin disponibilidad';
      porEstado.set(estado, (porEstado.get(estado) ?? 0) + 1);
      porDisp.set(disp, (porDisp.get(disp) ?? 0) + 1);
      return {
        id: c.id!,
        comprobante: String(rotuloC31(c) ?? ''),
        gestion: c.gestion ?? 0,
        descripcion: c.descripcion ?? '',
        monto: Number(c.montoTotal ?? 0),
        estado,
        disponibilidad: disp,
        folio: c.numeroFolio ?? '',
        ubicacion: c.ubicacionFisica ?? '',
        disponibleParaPrestamo,
        observacion: disponibleParaPrestamo
          ? 'Disponible'
          : this.motivo(c, enCustodia),
      };
    });

    const orden = (m: Map<string, number>) =>
      [...m.entries()].sort((a, b) => b[1] - a[1]);
    return {
      total: filas.length,
      disponibles: filas.filter((f) => f.disponibleParaPrestamo).length,
      porEstado: orden(porEstado).map(([estado, cantidad]) => ({
        estado,
        cantidad,
      })),
      porDisponibilidad: orden(porDisp).map(([disponibilidad, cantidad]) => ({
        disponibilidad,
        cantidad,
      })),
      filas,
    };
  }

  private motivo(c: ComprobantesC31, enCustodia: boolean): string {
    if (c.estadoFisico === EstadoFisicoC31.ELIMINADO) return 'Eliminado';
    if (c.estadoFisico === EstadoFisicoC31.ANULADO) return 'Anulado';
    if (c.estadoFisico === EstadoFisicoC31.REVERTIDO) return 'Revertido';
    if (!enCustodia) return 'Aún no está en archivo';
    if (c.disponibilidad === DisponibilidadC31.NO_DISPONIBLE)
      return 'No disponible';
    return 'Prestado';
  }

  async excel(ids: number[]): Promise<Buffer> {
    const inf = await this.generar(ids);
    const wb = new ExcelJS.Workbook();
    const hr = wb.addWorksheet('Resumen');
    hr.addRow(['Informe de disponibilidad de comprobantes C-31']).font = {
      bold: true,
      size: 14,
    };
    hr.addRow(['Generado', new Date().toLocaleString('es-BO')]);
    hr.addRow(['Comprobantes consultados', inf.total]);
    hr.addRow(['Disponibles para préstamo', inf.disponibles]);
    hr.addRow([]);
    hr.addRow(['Por estado', 'Cantidad']).font = { bold: true };
    inf.porEstado.forEach((e) => hr.addRow([e.estado, e.cantidad]));
    hr.addRow([]);
    hr.addRow(['Por disponibilidad', 'Cantidad']).font = { bold: true };
    inf.porDisponibilidad.forEach((e) =>
      hr.addRow([e.disponibilidad, e.cantidad]),
    );
    hr.columns = [{ width: 34 }, { width: 22 }];

    const ws = wb.addWorksheet('Detalle');
    ws.columns = [
      { header: 'Comprobante', key: 'comprobante', width: 18 },
      { header: 'Gestión', key: 'gestion', width: 9 },
      { header: 'Descripción', key: 'descripcion', width: 60 },
      { header: 'Monto (Bs)', key: 'monto', width: 14 },
      { header: 'Estado', key: 'estado', width: 16 },
      { header: 'Disponibilidad', key: 'disponibilidad', width: 20 },
      { header: 'Folio', key: 'folio', width: 10 },
      { header: 'Ubicación física', key: 'ubicacion', width: 28 },
      { header: 'Situación', key: 'observacion', width: 24 },
    ];
    ws.getRow(1).font = { bold: true };
    inf.filas.forEach((f) => ws.addRow(f));
    ws.getColumn('monto').numFmt = '#,##0.00';
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  async pdf(ids: number[]): Promise<Buffer> {
    const inf = await this.generar(ids);
    const doc = new PDFDocument({
      size: 'A4',
      layout: 'landscape',
      margin: 30,
      bufferPages: true,
    });
    const partes: Buffer[] = [];
    const fin = new Promise<Buffer>((res, rej) => {
      doc.on('data', (c: Buffer) => partes.push(c));
      doc.on('end', () => res(Buffer.concat(partes)));
      doc.on('error', rej);
    });
    const ancho = doc.page.width - 60;
    doc
      .font('Helvetica-Bold')
      .fontSize(14)
      .text('INFORME DE DISPONIBILIDAD DE COMPROBANTES C-31', {
        align: 'center',
      });
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#555')
      .text(`Generado: ${new Date().toLocaleString('es-BO')}`, {
        align: 'center',
      });
    doc.moveDown(0.6).fillColor('#000').fontSize(10);
    doc.text(
      `Consultados: ${inf.total}   ·   Disponibles para préstamo: ${inf.disponibles}   ·   No disponibles: ${inf.total - inf.disponibles}`,
    );
    doc.moveDown(0.3).fontSize(9);
    doc.text(
      'Por estado: ' +
        inf.porEstado.map((e) => `${e.estado} ${e.cantidad}`).join('  |  '),
    );
    doc.text(
      'Por disponibilidad: ' +
        inf.porDisponibilidad
          .map((e) => `${e.disponibilidad} ${e.cantidad}`)
          .join('  |  '),
    );
    doc.moveDown(0.6);

    const cols = [
      { t: 'Comprobante', w: 0.17 },
      { t: 'Gest.', w: 0.05 },
      { t: 'Descripción', w: 0.28 },
      { t: 'Monto', w: 0.09, r: true },
      { t: 'Estado', w: 0.1 },
      { t: 'Disponibilidad', w: 0.12 },
      { t: 'Folio', w: 0.05 },
      { t: 'Situación', w: 0.14 },
    ];
    const FS = 7.5;
    const MAX_LINEAS = 3; // la descripción larga termina en "…"
    const altoFila = (v: string[]) =>
      Math.max(
        ...v.map((t, i) => {
          const h = doc
            .font('Helvetica')
            .fontSize(FS)
            .heightOfString(t, { width: ancho * cols[i].w - 6 });
          return Math.min(h, FS * 1.25 * MAX_LINEAS);
        }),
      ) + 5;
    const fila = (v: string[], y: number, h: number, bold = false) => {
      let x = 30;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(FS);
      cols.forEach((c, i) => {
        doc.text(v[i] ?? '', x + 3, y + 2.5, {
          width: ancho * c.w - 6,
          height: h - 4,
          ellipsis: true,
          align: c.r ? 'right' : 'left',
        });
        x += ancho * c.w;
      });
      doc
        .moveTo(30, y + h)
        .lineTo(30 + ancho, y + h)
        .lineWidth(0.3)
        .strokeColor('#d1d5db')
        .stroke();
    };
    const cabecera = () => {
      const y = doc.y;
      doc.rect(30, y, ancho, 14).fill('#e5e7eb').fillColor('#000');
      fila(
        cols.map((c) => c.t),
        y,
        14,
        true,
      );
      doc.y = y + 14;
    };
    cabecera();
    for (const f of inf.filas) {
      const celdas = [
        f.comprobante,
        String(f.gestion),
        f.descripcion,
        f.monto.toLocaleString('es-BO', { minimumFractionDigits: 2 }),
        f.estado,
        f.disponibilidad,
        f.folio,
        f.observacion,
      ];
      const h = altoFila(celdas);
      if (doc.y + h > doc.page.height - 40) {
        doc.addPage();
        cabecera();
      }
      const y = doc.y;
      doc.fillColor(f.disponibleParaPrestamo ? '#000' : '#9a3412');
      fila(celdas, y, h);
      doc.fillColor('#000');
      doc.y = y + h;
    }
    doc.end();
    return fin;
  }
}
