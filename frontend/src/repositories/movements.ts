import { databaseTask, databaseTransaction } from '../database/connection';
import type { ExpenseTotal, MonthlyTotals, Movement, MovementFilters, MovementType } from '../types/finance';
import { assertSafeCents } from '../utils/money';
import { nextPeriod } from '../utils/dates';
import { newId } from '../utils/uuid';

const SELECT = `SELECT m.id, m.categoria_id AS categoryId, c.nombre AS categoryName,
 c.icono AS categoryIcon, c.color AS categoryColor, c.activo AS categoryActive,
 c.tipo AS type, m.monto_centavos AS amountCents, m.descripcion AS description,
 m.fecha AS date, m.creado_en AS createdAt, m.actualizado_en AS updatedAt,
 EXISTS(SELECT 1 FROM detalles_sueldo d WHERE d.movimiento_id = m.id) AS hasSalaryDetails
 FROM movimientos m JOIN categorias c ON c.id = m.categoria_id`;

export function getMovement(id: string): Promise<Movement | null> {
  return databaseTask((db) => db.getFirstAsync<Movement>(`${SELECT} WHERE m.id = ?`, [id]));
}

export function listMovements(filters: MovementFilters = {}, limit?: number): Promise<Movement[]> {
  return databaseTask((db) => {
    const where: string[] = [];
    const params: (string | number)[] = [];
    if (filters.type) { where.push('c.tipo = ?'); params.push(filters.type); }
    if (filters.categoryId) { where.push('m.categoria_id = ?'); params.push(filters.categoryId); }
    if (filters.period) {
      where.push('m.fecha >= ? AND m.fecha < ?');
      params.push(`${filters.period}-01`, `${nextPeriod(filters.period)}-01`);
    }
    if (filters.search?.trim()) {
      where.push('(instr(lower(c.nombre), lower(?)) > 0 OR instr(lower(coalesce(m.descripcion, \'\')), lower(?)) > 0)');
      params.push(filters.search.trim(), filters.search.trim());
    }
    const condition = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    const boundedLimit = limit === undefined ? '' : ' LIMIT ?';
    if (limit !== undefined) params.push(Math.max(1, Math.min(100, Math.trunc(limit))));
    return db.getAllAsync<Movement>(`${SELECT}${condition} ORDER BY m.fecha DESC, m.creado_en DESC, m.id DESC${boundedLimit}`, params);
  });
}

export function createMovement(input: {
  categoryId: string; type: MovementType; amountCents: number; date: string; description: string | null;
}): Promise<string> {
  return databaseTransaction(async (db) => {
    const category = await db.getFirstAsync<{ tipo: MovementType; activo: number }>(
      'SELECT tipo, activo FROM categorias WHERE id = ?', [input.categoryId],
    );
    if (!category || category.tipo !== input.type || category.activo !== 1) {
      throw new Error('Elige una categoría activa del tipo correcto.');
    }
    const id = newId();
    const now = new Date().toISOString();
    await db.runAsync(
      'INSERT INTO movimientos(id,categoria_id,monto_centavos,descripcion,fecha,creado_en,actualizado_en) VALUES(?,?,?,?,?,?,?)',
      [id, input.categoryId, input.amountCents, input.description, input.date, now, now],
    );
    return id;
  });
}

export function updateMovement(id: string, input: {
  categoryId: string; type: MovementType; amountCents: number; date: string; description: string | null;
}): Promise<void> {
  return databaseTransaction(async (db) => {
    const existing = await db.getFirstAsync<Movement>(`${SELECT} WHERE m.id = ?`, [id]);
    if (!existing) throw new Error('El movimiento ya no existe.');
    if (existing.type !== input.type) throw new Error('No se puede cambiar el tipo del movimiento.');
    if (existing.hasSalaryDetails) throw new Error('Este sueldo requiere la edición salarial completa.');
    const category = await db.getFirstAsync<{ tipo: MovementType; activo: number }>(
      'SELECT tipo, activo FROM categorias WHERE id = ?', [input.categoryId],
    );
    const keepArchived = input.categoryId === existing.categoryId;
    if (!category || category.tipo !== input.type || (!keepArchived && category.activo !== 1)) {
      throw new Error('Elige una categoría activa del tipo correcto.');
    }
    await db.runAsync(
      'UPDATE movimientos SET categoria_id = ?, monto_centavos = ?, descripcion = ?, fecha = ?, actualizado_en = ? WHERE id = ?',
      [input.categoryId, input.amountCents, input.description, input.date, new Date().toISOString(), id],
    );
  });
}

export function deleteMovement(id: string): Promise<void> {
  return databaseTransaction(async (db) => {
    const result = await db.runAsync('DELETE FROM movimientos WHERE id = ?', [id]);
    if (result.changes !== 1) throw new Error('El movimiento ya no existe.');
  });
}

export function getMonthlyTotals(period: string): Promise<MonthlyTotals> {
  return databaseTask(async (db) => {
    const row = await db.getFirstAsync<{ incomeCents: number; expenseCents: number }>(
      `SELECT COALESCE(SUM(CASE WHEN c.tipo = 'ingreso' THEN m.monto_centavos ELSE 0 END),0) AS incomeCents,
       COALESCE(SUM(CASE WHEN c.tipo = 'gasto' THEN m.monto_centavos ELSE 0 END),0) AS expenseCents
       FROM movimientos m JOIN categorias c ON c.id = m.categoria_id
       WHERE m.fecha >= ? AND m.fecha < ?`,
      [`${period}-01`, `${nextPeriod(period)}-01`],
    );
    return { incomeCents: assertSafeCents(row?.incomeCents ?? 0), expenseCents: assertSafeCents(row?.expenseCents ?? 0) };
  });
}

export function getMonthlyExpensesByCategory(period: string, throughDate?: string): Promise<ExpenseTotal[]> {
  return databaseTask(async (db) => {
    const rows = await db.getAllAsync<ExpenseTotal>(
      `SELECT c.id AS categoryId, c.nombre AS categoryName, c.color,
       SUM(m.monto_centavos) AS amountCents FROM movimientos m JOIN categorias c ON c.id = m.categoria_id
       WHERE c.tipo = 'gasto' AND m.fecha >= ? AND m.fecha <= ?
       GROUP BY c.id, c.nombre, c.color ORDER BY amountCents DESC`,
      [`${period}-01`, throughDate && throughDate < `${period}-31` ? throughDate : `${period}-31`],
    );
    return rows.map((row) => ({ ...row, amountCents: assertSafeCents(row.amountCents) }));
  });
}
