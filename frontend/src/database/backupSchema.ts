export const DOMAIN_TABLES = [
  'monedas', 'configuracion', 'categorias', 'movimientos', 'detalles_sueldo',
  'descuentos_sueldo', 'presupuestos', 'presupuestos_gasto', 'ahorros_generales',
  'movimientos_ahorro_general', 'metas_ahorro', 'movimientos_meta',
  'presupuestos_ahorro_general', 'presupuestos_metas',
] as const;

// Technical metadata is deliberately outside the 14 financial domain tables.
export const SCHEMA_V2 = `
CREATE TABLE backup_state (
  id INTEGER PRIMARY KEY NOT NULL CHECK(id = 1),
  revision INTEGER NOT NULL DEFAULT 0,
  uploaded_revision INTEGER NOT NULL DEFAULT 0,
  last_success TEXT
);
INSERT INTO backup_state(id, revision, uploaded_revision) VALUES (1, 1, 0);
${DOMAIN_TABLES.flatMap((table) => ['INSERT', 'UPDATE', 'DELETE'].map((operation) => `
CREATE TRIGGER backup_dirty_${table}_${operation.toLowerCase()} AFTER ${operation} ON ${table}
${table === 'configuracion' && operation === 'UPDATE' ? 'WHEN NEW.moneda_codigo IS NOT OLD.moneda_codigo' : ''}
BEGIN UPDATE backup_state SET revision = revision + 1 WHERE id = 1; END;`)).join('\n')}
`;
