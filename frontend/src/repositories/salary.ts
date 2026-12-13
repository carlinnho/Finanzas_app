import { databaseTask, databaseTransaction } from '../database/connection';
import type { Movement, SalaryDetail, SalaryDiscount } from '../types/finance';
import { newId } from '../utils/uuid';

type SalaryPersist = { grossCents: number; netCents: number; afp: string | null; date: string; description: string | null;
  discounts: { id?: string; concept: string; kind: 'fijo' | 'porcentaje'; value: number }[] };

export function getSalaryDetail(id: string): Promise<SalaryDetail | null> {
  return databaseTask(async (db) => {
    const movement = await db.getFirstAsync<Movement>(`SELECT m.id, m.categoria_id AS categoryId,
      c.nombre AS categoryName, c.icono AS categoryIcon, c.color AS categoryColor,
      c.activo AS categoryActive, c.tipo AS type, m.monto_centavos AS amountCents,
      m.descripcion AS description, m.fecha AS date, m.creado_en AS createdAt,
      m.actualizado_en AS updatedAt, 1 AS hasSalaryDetails
      FROM movimientos m JOIN categorias c ON c.id=m.categoria_id
      JOIN detalles_sueldo d ON d.movimiento_id=m.id WHERE m.id=?`, [id]);
    if (!movement) return null;
    const detail = await db.getFirstAsync<{ grossCents: number; afp: string | null }>(
      'SELECT sueldo_bruto_centavos AS grossCents, afp FROM detalles_sueldo WHERE movimiento_id=?', [id]);
    const discounts = await db.getAllAsync<SalaryDiscount>(
      'SELECT id, concepto AS concept, tipo_calculo AS kind, valor AS value FROM descuentos_sueldo WHERE movimiento_id=? ORDER BY rowid', [id]);
    return { movement, grossCents: detail!.grossCents, afp: detail!.afp, discounts };
  });
}

export function persistSalary(input: SalaryPersist, id?: string): Promise<string> {
  return databaseTransaction(async (db) => {
    const category = await db.getFirstAsync<{ id: string }>(
      "SELECT id FROM categorias WHERE codigo_sistema='SUELDO' AND activo=1");
    if (!category) throw new Error('La categoría Sueldo no está disponible.');
    const now = new Date().toISOString();
    const movementId = id ?? newId();
    if (id) {
      const old = await db.getFirstAsync<{ id: string }>('SELECT movimiento_id AS id FROM detalles_sueldo WHERE movimiento_id=?', [id]);
      if (!old) throw new Error('El detalle de este sueldo ya no existe.');
      await db.runAsync('UPDATE movimientos SET monto_centavos=?, descripcion=?, fecha=?, actualizado_en=? WHERE id=?',
        [input.netCents, input.description, input.date, now, id]);
      await db.runAsync('UPDATE detalles_sueldo SET sueldo_bruto_centavos=?, afp=? WHERE movimiento_id=?',
        [input.grossCents, input.afp, id]);
      await db.runAsync('DELETE FROM descuentos_sueldo WHERE movimiento_id=?', [id]);
    } else {
      await db.runAsync('INSERT INTO movimientos(id,categoria_id,monto_centavos,descripcion,fecha,creado_en,actualizado_en) VALUES(?,?,?,?,?,?,?)',
        [movementId, category.id, input.netCents, input.description, input.date, now, now]);
      await db.runAsync('INSERT INTO detalles_sueldo(movimiento_id,sueldo_bruto_centavos,afp) VALUES(?,?,?)',
        [movementId, input.grossCents, input.afp]);
    }
    for (const discount of input.discounts) {
      await db.runAsync('INSERT INTO descuentos_sueldo(id,movimiento_id,concepto,tipo_calculo,valor) VALUES(?,?,?,?,?)',
        [discount.id ?? newId(), movementId, discount.concept, discount.kind, discount.value]);
    }
    return movementId;
  });
}
