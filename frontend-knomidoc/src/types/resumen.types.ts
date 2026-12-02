/** Respuesta de GET /resumen: alimenta el panel principal y las insignias del menú. */
export interface ResumenSistema {
  comprobantes: {
    total: number
    elaborados: number
    firmados: number
    enArchivo: number
    archivados: number
    eliminados: number
    /** Prestados activamente (cuaderno o nota) */
    prestados: number
    anulados: number
    revertidos: number
    conImputacion: number
    sinImputacion: number
  }
  /** Comprobantes vigentes que aún requieren regularizar su vínculo. */
  regularizacion: {
    sinActa: number
    sinCarpeta: number
    total: number
  }
  archivo: { depositos: number; estantes: number; carpetas: number }
  actas: number
  prestamosActivos: { cuaderno: number; nota: number }
}
