import { resolve } from 'path';

/**
 * Carpeta PRIVADA de archivos del sistema (fuera de /uploads, que se sirve sin
 * login). Guarda las evidencias de los préstamos por cuaderno. Se configura con
 * C31_STORAGE_DIR.
 */
export const C31_STORAGE_DIR = resolve(
  process.env.C31_STORAGE_DIR ?? './storage/c31',
);

export const MAX_ADJUNTO_BYTES = 20 * 1024 * 1024;

export const TIPOS_PERMITIDOS: Record<
  string,
  { ext: string; firma: number[][] }
> = {
  'application/pdf': { ext: '.pdf', firma: [[0x25, 0x50, 0x44, 0x46]] },
  'image/jpeg': { ext: '.jpg', firma: [[0xff, 0xd8, 0xff]] },
  'image/png': { ext: '.png', firma: [[0x89, 0x50, 0x4e, 0x47]] },
  'image/webp': { ext: '.webp', firma: [[0x52, 0x49, 0x46, 0x46]] },
};

/** El tipo declarado por el cliente se contrasta con los primeros bytes reales. */
export function coincideFirma(buffer: Buffer, mime: string): boolean {
  const def = TIPOS_PERMITIDOS[mime];
  if (!def) return false;
  return def.firma.some((f) => f.every((byte, i) => buffer[i] === byte));
}
