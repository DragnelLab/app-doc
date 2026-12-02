-- Migración al modelo del Informe Técnico y Funcional (SIGEP C-31).
-- Base ya existente: levantar primero el backend nuevo (DB_SYNCHRONIZE=true crea las columnas
-- nuevas: disponibilidad, reemplazado_por_id, devuelto_por_*) y ejecutar este script UNA vez,
-- con respaldo previo. Es idempotente.
BEGIN;

-- Disponibilidad de custodia (eje aparte del estado)
ALTER TABLE comprobantes_c31 ADD COLUMN IF NOT EXISTS disponibilidad VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE';

-- PRESTADO -> vuelve a su estado de archivo y pasa a disponibilidad de préstamo
UPDATE comprobantes_c31 c
   SET disponibilidad = CASE
         WHEN EXISTS (SELECT 1 FROM prestamos_nota n WHERE n.comprobante_id = c.id AND n.estado_prestamo = 'ENTREGADO')
           THEN 'PRESTADO_NOTA'
         ELSE 'PRESTADO_CUADERNO' END,
       estado_fisico = CASE
         WHEN COALESCE(TRIM(c.numero_folio), '') <> ''
          AND COALESCE(TRIM(c.ubicacion_fisica), '') NOT IN ('', 'ARCHIVOS GAMSL', 'ARCHIVOS CENTRAL GAMSL')
           THEN 'ARCHIVADO' ELSE 'EN_ARCHIVO' END
 WHERE c.estado_fisico = 'PRESTADO';

-- NO_ENCONTRADO -> sigue en archivo pero NO_DISPONIBLE
UPDATE comprobantes_c31
   SET disponibilidad = 'NO_DISPONIBLE',
       estado_fisico = CASE
         WHEN COALESCE(TRIM(numero_folio), '') <> ''
          AND COALESCE(TRIM(ubicacion_fisica), '') NOT IN ('', 'ARCHIVOS GAMSL', 'ARCHIVOS CENTRAL GAMSL')
           THEN 'ARCHIVADO' ELSE 'EN_ARCHIVO' END
 WHERE estado_fisico = 'NO_ENCONTRADO';

-- Nombres nuevos del ciclo
UPDATE comprobantes_c31 SET estado_fisico = 'ELABORADO' WHERE estado_fisico IN ('EN_TRAMITE', 'OBSERVADO');
UPDATE comprobantes_c31 SET estado_fisico = 'FIRMADO'   WHERE estado_fisico = 'EN_REVISION';

-- ELABORADO/FIRMADO se deciden por completitud (beneficiarios, descripción, fecha y monto total)
UPDATE comprobantes_c31 c
   SET estado_fisico = 'FIRMADO'
 WHERE c.estado_fisico = 'ELABORADO'
   AND COALESCE(c.monto_total, 0) > 0
   AND c.fecha_elaboracion IS NOT NULL
   AND COALESCE(TRIM(c.descripcion), '') <> ''
   AND EXISTS (SELECT 1 FROM c31_beneficiarios b WHERE b.comprobante_id = c.id);

-- Los eliminados (borrado lógico) pasan a ser un estado visible: ELIMINADO + NO_DISPONIBLE
UPDATE comprobantes_c31
   SET estado_fisico = 'ELIMINADO', disponibilidad = 'NO_DISPONIBLE', fecha_eliminacion = NULL
 WHERE fecha_eliminacion IS NOT NULL;

-- Historial: mismos nombres de estado
UPDATE c31_historial SET estado_anterior = 'ELABORADO' WHERE estado_anterior IN ('EN_TRAMITE', 'OBSERVADO');
UPDATE c31_historial SET estado_nuevo    = 'ELABORADO' WHERE estado_nuevo    IN ('EN_TRAMITE', 'OBSERVADO');
UPDATE c31_historial SET estado_anterior = 'FIRMADO'   WHERE estado_anterior = 'EN_REVISION';
UPDATE c31_historial SET estado_nuevo    = 'FIRMADO'   WHERE estado_nuevo    = 'EN_REVISION';
UPDATE c31_historial SET estado_anterior = 'ARCHIVADO' WHERE estado_anterior = 'PRESTADO';
UPDATE c31_historial SET estado_nuevo    = 'ARCHIVADO' WHERE estado_nuevo    = 'PRESTADO';
UPDATE c31_historial SET estado_anterior = 'EN_ARCHIVO' WHERE estado_anterior = 'NO_ENCONTRADO';
UPDATE c31_historial SET estado_nuevo    = 'EN_ARCHIVO' WHERE estado_nuevo    = 'NO_ENCONTRADO';

-- Actas: total = 1 por comprobante individual + 1 por grupo unido
UPDATE actas_entrega a
   SET cantidad_comprobantes = (
     SELECT COUNT(*) FILTER (WHERE c.grupo_union_id IS NULL)
          + COUNT(DISTINCT c.grupo_union_id)
       FROM comprobantes_c31 c WHERE c.acta_entrega_id = a.id);

-- Digitalización retirada del sistema (descomente para borrar los datos antiguos):
-- ALTER TABLE comprobantes_c31 DROP COLUMN IF EXISTS archivo_adjunto_url, DROP COLUMN IF EXISTS fecha_digitalizacion;
-- DROP TABLE IF EXISTS c31_adjuntos;

COMMIT;
