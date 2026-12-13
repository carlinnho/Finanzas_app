import { databaseTask, databaseTransaction } from '../database/connection';
import { loadLedger } from './ledger';
import { validateSavingsTimeline } from '../services/financialRules';
import type { SavingsEntity, SavingsKind, SavingsOperation, SavingsOperationKind } from '../types/finance';
import { todayLocal } from '../utils/dates';
import { safeCents } from '../utils/money';
import { newId } from '../utils/uuid';

function tables(kind: SavingsKind) {
  return kind === 'general'
    ? { entity: 'ahorros_generales', operation: 'movimientos_ahorro_general', fk: 'ahorro_general_id' }
    : { entity: 'metas_ahorro', operation: 'movimientos_meta', fk: 'meta_id' };
}

export function listSavingsEntities(kind: SavingsKind, throughDate = todayLocal()): Promise<SavingsEntity[]> {
  return databaseTask(async (db) => {
    const { entity, operation, fk } = tables(kind);
    const target = kind === 'meta' ? 'e.monto_objetivo_centavos AS targetCents, e.fecha_objetivo AS targetDate' : 'NULL AS targetCents, NULL AS targetDate';
    const rows = await db.getAllAsync<SavingsEntity>(`SELECT e.id, e.nombre AS name, e.descripcion AS description,
      e.icono AS icon, e.color, e.activo AS active, ${target}, e.creado_en AS createdAt,
      e.actualizado_en AS updatedAt, COALESCE((SELECT SUM(CASE WHEN o.tipo='aporte' THEN o.monto_centavos ELSE -o.monto_centavos END)
      FROM ${operation} o WHERE o.${fk}=e.id AND o.fecha <= ?),0) AS balanceCents
      FROM ${entity} e ORDER BY e.activo DESC, e.nombre COLLATE NOCASE`, [throughDate]);
    return rows.map((row) => ({ ...row, kind, balanceCents: safeCents(row.balanceCents) }));
  });
}

export function listSavingsOperations(kind: SavingsKind, entityId: string): Promise<SavingsOperation[]> {
  return databaseTask(async (db) => {
    const { operation, fk } = tables(kind);
    const rows = await db.getAllAsync<SavingsOperation>(`SELECT id, ${fk} AS entityId, tipo AS type,
      monto_centavos AS amountCents, descripcion AS description, fecha AS date,
      creado_en AS createdAt, actualizado_en AS updatedAt FROM ${operation}
      WHERE ${fk}=? ORDER BY fecha DESC, creado_en DESC, id DESC`, [entityId]);
    return rows.map((row) => ({ ...row, kind }));
  });
}

type EntityInput = { kind: SavingsKind; name: string; description: string | null; icon: string; color: string;
  targetCents: number | null; targetDate: string | null };

export function persistSavingsEntity(input: EntityInput, id?: string): Promise<string> {
  return databaseTransaction(async (db) => {
    const { entity } = tables(input.kind);
    const now = new Date().toISOString();
    const entityId = id ?? newId();
    if (id) {
      const exists = await db.getFirstAsync<{ id: string }>(`SELECT id FROM ${entity} WHERE id=?`, [id]);
      if (!exists) throw new Error('El ahorro ya no existe.');
      if (input.kind === 'meta') await db.runAsync(`UPDATE ${entity} SET nombre=?,descripcion=?,icono=?,color=?,monto_objetivo_centavos=?,fecha_objetivo=?,actualizado_en=? WHERE id=?`,
        [input.name, input.description, input.icon, input.color, input.targetCents, input.targetDate, now, id]);
      else await db.runAsync(`UPDATE ${entity} SET nombre=?,descripcion=?,icono=?,color=?,actualizado_en=? WHERE id=?`,
        [input.name, input.description, input.icon, input.color, now, id]);
    } else if (input.kind === 'meta') {
      await db.runAsync(`INSERT INTO ${entity}(id,nombre,descripcion,monto_objetivo_centavos,fecha_objetivo,icono,color,activo,creado_en,actualizado_en) VALUES(?,?,?,?,?,?,?,1,?,?)`,
        [entityId, input.name, input.description, input.targetCents, input.targetDate, input.icon, input.color, now, now]);
    } else {
      await db.runAsync(`INSERT INTO ${entity}(id,nombre,descripcion,icono,color,activo,creado_en,actualizado_en) VALUES(?,?,?,?,?,1,?,?)`,
        [entityId, input.name, input.description, input.icon, input.color, now, now]);
    }
    return entityId;
  });
}

export function setSavingsEntityActive(kind: SavingsKind, id: string, active: boolean): Promise<void> {
  return databaseTransaction(async (db) => {
    const { entity, operation, fk } = tables(kind);
    const exists = await db.getFirstAsync<{ id: string }>(`SELECT id FROM ${entity} WHERE id=?`, [id]);
    if (!exists) throw new Error('El ahorro ya no existe.');
    if (!active && kind === 'general') {
      const row = await db.getFirstAsync<{ balance: number }>(`SELECT COALESCE(SUM(CASE WHEN tipo='aporte' THEN monto_centavos ELSE -monto_centavos END),0) AS balance FROM ${operation} WHERE ${fk}=?`, [id]);
      if (row?.balance !== 0) throw new Error('Solo puedes archivar un ahorro con saldo cero.');
    }
    await db.runAsync(`UPDATE ${entity} SET activo=?, actualizado_en=? WHERE id=?`, [active ? 1 : 0, new Date().toISOString(), id]);
  });
}

type OperationInput = { kind: SavingsKind; entityId: string; type: SavingsOperationKind; amountCents: number;
  description: string | null; date: string };

export function persistSavingsOperation(input: OperationInput, id?: string): Promise<string> {
  return databaseTransaction(async (db) => {
    const { entity, operation, fk } = tables(input.kind);
    const owner = await db.getFirstAsync<{ activo: number }>(`SELECT activo FROM ${entity} WHERE id=?`, [input.entityId]);
    if (!owner) throw new Error('El ahorro ya no existe.');
    if (!id && owner.activo !== 1) throw new Error('Reactiva el ahorro antes de registrar operaciones.');
    const existing = id ? await db.getFirstAsync<{ date: string; ownerId: string }>(
      `SELECT fecha AS date, ${fk} AS ownerId FROM ${operation} WHERE id=?`, [id]) : null;
    if (id && (!existing || existing.ownerId !== input.entityId)) throw new Error('La operación ya no existe en este ahorro.');
    const before = await loadLedger(db);
    const now = new Date().toISOString();
    const operationId = id ?? newId();
    if (id) await db.runAsync(`UPDATE ${operation} SET tipo=?,monto_centavos=?,descripcion=?,fecha=?,actualizado_en=? WHERE id=?`,
      [input.type, input.amountCents, input.description, input.date, now, id]);
    else await db.runAsync(`INSERT INTO ${operation}(id,${fk},tipo,monto_centavos,descripcion,fecha,creado_en,actualizado_en) VALUES(?,?,?,?,?,?,?,?)`,
      [operationId, input.entityId, input.type, input.amountCents, input.description, input.date, now, now]);
    validateSavingsTimeline(before, await loadLedger(db), existing?.date && existing.date < input.date ? existing.date : input.date);
    if (!owner.activo && input.kind === 'general') {
      const balance = await db.getFirstAsync<{ cents: number }>(`SELECT COALESCE(SUM(CASE WHEN tipo='aporte' THEN monto_centavos ELSE -monto_centavos END),0) AS cents FROM ${operation} WHERE ${fk}=?`, [input.entityId]);
      if (balance?.cents !== 0) throw new Error('Reactiva el ahorro antes de cambiar su saldo final.');
    }
    return operationId;
  });
}

export function deleteSavingsOperation(kind: SavingsKind, id: string): Promise<void> {
  return databaseTransaction(async (db) => {
    const { operation } = tables(kind);
    const { entity, fk } = tables(kind);
    const existing = await db.getFirstAsync<{ date: string; entityId: string }>(`SELECT fecha AS date, ${fk} AS entityId FROM ${operation} WHERE id=?`, [id]);
    if (!existing) throw new Error('La operación ya no existe.');
    const before = await loadLedger(db);
    await db.runAsync(`DELETE FROM ${operation} WHERE id=?`, [id]);
    validateSavingsTimeline(before, await loadLedger(db), existing.date);
    const owner = await db.getFirstAsync<{ active: number }>(`SELECT activo AS active FROM ${entity} WHERE id=?`, [existing.entityId]);
    if (owner?.active === 0 && kind === 'general') {
      const balance = await db.getFirstAsync<{ cents: number }>(`SELECT COALESCE(SUM(CASE WHEN tipo='aporte' THEN monto_centavos ELSE -monto_centavos END),0) AS cents FROM ${operation} WHERE ${fk}=?`, [existing.entityId]);
      if (balance?.cents !== 0) throw new Error('Reactiva el ahorro antes de cambiar su saldo final.');
    }
  });
}
