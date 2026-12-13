import type { SQLiteDatabase } from 'expo-sqlite';

import { databaseTask } from '../database/connection';
import { calculateFinancialSnapshot, type LedgerEvent } from '../services/financialRules';
import type { FinancialActivity, FinancialSnapshot } from '../types/finance';
import { todayLocal } from '../utils/dates';
import { assertSafeCents } from '../utils/money';

type RawEvent = Omit<LedgerEvent, 'amountCents'> & { amountCents: number };

export async function loadLedger(db: SQLiteDatabase, throughDate?: string): Promise<LedgerEvent[]> {
  const dateCondition = throughDate ?? '9999-12-31';
  const rows = await db.getAllAsync<RawEvent>(`
    SELECT m.fecha AS date, c.tipo AS bucket, m.monto_centavos AS amountCents,
      NULL AS direction, NULL AS entityKey
    FROM movimientos m JOIN categorias c ON c.id=m.categoria_id WHERE m.fecha <= ?
    UNION ALL
    SELECT o.fecha, 'general', o.monto_centavos, o.tipo, 'general:' || o.ahorro_general_id
    FROM movimientos_ahorro_general o WHERE o.fecha <= ?
    UNION ALL
    SELECT o.fecha, 'meta', o.monto_centavos, o.tipo, 'meta:' || o.meta_id
    FROM movimientos_meta o WHERE o.fecha <= ?`, [dateCondition, dateCondition, dateCondition]);
  return rows.map((row) => ({ ...row, amountCents: assertSafeCents(row.amountCents) }));
}

export function getFinancialSnapshot(period: string): Promise<FinancialSnapshot> {
  return databaseTask(async (db) => {
    const today = todayLocal();
    return calculateFinancialSnapshot(await loadLedger(db, today), period, today);
  });
}

export function listRecentActivity(period: string, throughDate: string, limit = 3): Promise<FinancialActivity[]> {
  return databaseTask(async (db) => db.getAllAsync<FinancialActivity>(`
    SELECT id, title, description, date, amountCents, icon, bucket, direction FROM (
      SELECT m.id, c.nombre AS title, m.descripcion AS description, m.fecha AS date,
        m.monto_centavos AS amountCents, c.icono AS icon, c.tipo AS bucket,
        NULL AS direction, m.creado_en AS createdAt FROM movimientos m
        JOIN categorias c ON c.id=m.categoria_id
      UNION ALL
      SELECT o.id, a.nombre, o.descripcion, o.fecha, o.monto_centavos,
        a.icono, 'general', o.tipo, o.creado_en FROM movimientos_ahorro_general o
        JOIN ahorros_generales a ON a.id=o.ahorro_general_id
      UNION ALL
      SELECT o.id, a.nombre, o.descripcion, o.fecha, o.monto_centavos,
        a.icono, 'meta', o.tipo, o.creado_en FROM movimientos_meta o
        JOIN metas_ahorro a ON a.id=o.meta_id
    ) WHERE date >= ? AND date <= ? ORDER BY date DESC, createdAt DESC, id DESC LIMIT ?`,
    [`${period}-01`, throughDate < `${period}-31` ? throughDate : `${period}-31`, Math.max(1, Math.min(30, limit))]));
}
