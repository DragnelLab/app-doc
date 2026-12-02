-- N° de compromiso del preventivo (gasto con imputación): 1, 2, 3...
-- Un mismo N° de PREV puede repetirse en la gestión si lleva distinto compromiso.
-- Los registros existentes quedan con compromiso 1. En sin imputación (DEV) es siempre 1.
-- (Con DB_SYNCHRONIZE activo TypeORM crea la columna solo; este script es para producción.)
ALTER TABLE c31_preventivos
  ADD COLUMN IF NOT EXISTS numero_compromiso integer NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS idx_c31_prev_numero_comp
  ON c31_preventivos (UPPER(numero_preventivo), numero_compromiso);
