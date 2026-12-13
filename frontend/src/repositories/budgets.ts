import { databaseTask, databaseTransaction } from '../database/connection';
import {
  budgetRemaining,
  budgetUtilization,
  calculateProjectedGoalQuota,
  calculatedAllocation,
  isoTimestampToLocalPeriod,
} from '../services/financialRules';
import type { AssignmentMode, Budget, BudgetAssignment, BudgetTarget } from '../types/finance';
import { currentPeriod, nextPeriod } from '../utils/dates';
import { safeCents } from '../utils/money';
import { newId } from '../utils/uuid';

const TABLES: Record<BudgetTarget, { table: string; fk: string; entity: string; name: string; icon: string; color: string; active: string; executed: string }> = {
  gasto: { table: 'presupuestos_gasto', fk: 'categoria_id', entity: 'categorias', name: 'nombre', icon: 'icono', color: 'color', active: 'activo', executed: 'movimientos' },
  general: { table: 'presupuestos_ahorro_general', fk: 'ahorro_general_id', entity: 'ahorros_generales', name: 'nombre', icon: 'icono', color: 'color', active: 'activo', executed: 'movimientos_ahorro_general' },
  meta: { table: 'presupuestos_metas', fk: 'meta_id', entity: 'metas_ahorro', name: 'nombre', icon: 'icono', color: 'color', active: 'activo', executed: 'movimientos_meta' },
};

function periodParts(period: string): [number, number] { return period.split('-').map(Number) as [number, number]; }

async function monthlyIncome(db: import('expo-sqlite').SQLiteDatabase, start: string, end: string): Promise<number> {
  const row = await db.getFirstAsync<{ cents: number }>(`SELECT COALESCE(SUM(m.monto_centavos),0) AS cents
    FROM movimientos m JOIN categorias c ON c.id=m.categoria_id
    WHERE c.tipo='ingreso' AND m.fecha >= ? AND m.fecha <= ?`, [start, end]);
  return safeCents(row?.cents ?? 0);
}

export function getBudget(period: string, throughDate?: string, nowPeriod = currentPeriod()): Promise<Budget> {
  return databaseTask(async (db) => {
    const [year, month] = periodParts(period);
    const start = `${period}-01`, end = throughDate && throughDate < `${period}-31` ? throughDate : `${period}-31`;
    const header = await db.getFirstAsync<{ id: string }>('SELECT id FROM presupuestos WHERE anio=? AND mes=?', [year, month]);
    const incomeCents = await monthlyIncome(db, start, end);
    const spendingAssignments: BudgetAssignment[] = [];
    const savingsAssignments: BudgetAssignment[] = [];
    const manualMetaIds = new Set<string>();
    if (header) for (const target of ['gasto', 'general', 'meta'] as BudgetTarget[]) {
      const t = TABLES[target];
      const executed = target === 'gasto'
        ? `SELECT COALESCE(SUM(o.monto_centavos),0) FROM movimientos o WHERE o.categoria_id=a.${t.fk} AND o.fecha >= ? AND o.fecha <= ?`
        : `SELECT COALESCE(SUM(CASE WHEN o.tipo='aporte' THEN o.monto_centavos ELSE -o.monto_centavos END),0)
           FROM ${t.executed} o WHERE o.${t.fk}=a.${t.fk} AND o.fecha >= ? AND o.fecha <= ?`;
      const rows = await db.getAllAsync<{ id: string; targetId: string; name: string; icon: string; color: string;
        mode: AssignmentMode; value: number; executedCents: number }>(`SELECT a.id, a.${t.fk} AS targetId,
        e.${t.name} AS name, e.${t.icon} AS icon, e.${t.color} AS color,
        a.tipo_asignacion AS mode, a.valor AS value, (${executed}) AS executedCents
        FROM ${t.table} a JOIN ${t.entity} e ON e.id=a.${t.fk} WHERE a.presupuesto_id=?
        ORDER BY e.${t.name} COLLATE NOCASE`, [start, end, header.id]);
      for (const row of rows) {
        if (target === 'meta') manualMetaIds.add(row.targetId);
        const plannedCents = calculatedAllocation(incomeCents, row.mode, row.value);
        const executedCents = safeCents(row.executedCents);
        const assignment: BudgetAssignment = { ...row, target, plannedCents, executedCents,
          remainingCents: budgetRemaining(plannedCents, executedCents),
          utilizationPercent: budgetUtilization(plannedCents, executedCents) };
        if (target === 'gasto') spendingAssignments.push(assignment);
        else savingsAssignments.push(assignment);
      }
    }

    const isFuturePeriod = period > nowPeriod;
    const nowStart = `${nowPeriod}-01`;
    const nextOfNowStart = isFuturePeriod ? `${nextPeriod(nowPeriod)}-01` : start;
    const manualNowPlannedByMetaId = new Map<string, number>();
    if (isFuturePeriod) {
      const [nowYear, nowMonth] = periodParts(nowPeriod);
      const nowHeader = await db.getFirstAsync<{ id: string }>('SELECT id FROM presupuestos WHERE anio=? AND mes=?', [nowYear, nowMonth]);
      if (nowHeader) {
        const nowIncomeCents = await monthlyIncome(db, nowStart, `${nowPeriod}-31`);
        const nowMetaRows = await db.getAllAsync<{ targetId: string; mode: AssignmentMode; value: number }>(
          'SELECT meta_id AS targetId, tipo_asignacion AS mode, valor AS value FROM presupuestos_metas WHERE presupuesto_id=?',
          [nowHeader.id],
        );
        for (const row of nowMetaRows) {
          manualNowPlannedByMetaId.set(row.targetId, calculatedAllocation(nowIncomeCents, row.mode, row.value));
        }
      }
    }

    const scheduledGoals = await db.getAllAsync<{
      id: string; name: string; icon: string; color: string; targetCents: number;
      targetDate: string; createdAt: string; firstOperationDate: string | null;
      balanceBeforePeriodCents: number; balanceBeforeNowCents: number;
      actualBalanceEndOfNowCents: number; executedCents: number;
    }>(`SELECT e.id, e.nombre AS name, e.icono AS icon, e.color AS color,
        e.monto_objetivo_centavos AS targetCents, e.fecha_objetivo AS targetDate, e.creado_en AS createdAt,
        (SELECT MIN(o.fecha) FROM movimientos_meta o WHERE o.meta_id=e.id) AS firstOperationDate,
        COALESCE((SELECT SUM(CASE WHEN o.tipo='aporte' THEN o.monto_centavos ELSE -o.monto_centavos END)
          FROM movimientos_meta o WHERE o.meta_id=e.id AND o.fecha < ?), 0) AS balanceBeforePeriodCents,
        COALESCE((SELECT SUM(CASE WHEN o.tipo='aporte' THEN o.monto_centavos ELSE -o.monto_centavos END)
          FROM movimientos_meta o WHERE o.meta_id=e.id AND o.fecha < ?), 0) AS balanceBeforeNowCents,
        COALESCE((SELECT SUM(CASE WHEN o.tipo='aporte' THEN o.monto_centavos ELSE -o.monto_centavos END)
          FROM movimientos_meta o WHERE o.meta_id=e.id AND o.fecha < ?), 0) AS actualBalanceEndOfNowCents,
        COALESCE((SELECT SUM(CASE WHEN o.tipo='aporte' THEN o.monto_centavos ELSE -o.monto_centavos END)
          FROM movimientos_meta o WHERE o.meta_id=e.id AND o.fecha >= ? AND o.fecha <= ?), 0) AS executedCents
      FROM metas_ahorro e
      WHERE e.activo=1 AND e.fecha_objetivo IS NOT NULL
      ORDER BY e.nombre COLLATE NOCASE`, [start, isFuturePeriod ? nowStart : start, nextOfNowStart, start, end]);

    for (const goal of scheduledGoals) {
      if (manualMetaIds.has(goal.id)) continue;
      const createdPeriod = isoTimestampToLocalPeriod(goal.createdAt);
      const firstOpPeriod = goal.firstOperationDate ? goal.firstOperationDate.slice(0, 7) : null;
      const startPeriod = createdPeriod && firstOpPeriod
        ? (firstOpPeriod < createdPeriod ? firstOpPeriod : createdPeriod)
        : (firstOpPeriod ?? createdPeriod);
      const quota = calculateProjectedGoalQuota({
        targetCents: safeCents(goal.targetCents),
        period,
        targetDate: goal.targetDate,
        startPeriod,
        nowPeriod,
        balanceBeforePeriodCents: safeCents(goal.balanceBeforePeriodCents),
        balanceBeforeNowCents: safeCents(goal.balanceBeforeNowCents),
        actualBalanceEndOfNowCents: safeCents(goal.actualBalanceEndOfNowCents),
        balanceBeforeStartCents: 0,
        manualNowPlannedCents: isFuturePeriod ? (manualNowPlannedByMetaId.get(goal.id) ?? null) : null,
      });
      if (!quota) continue;
      const executedCents = safeCents(goal.executedCents);
      savingsAssignments.push({
        id: `auto:meta:${goal.id}`,
        target: 'meta',
        targetId: goal.id,
        name: goal.name,
        icon: goal.icon,
        color: goal.color,
        mode: 'fijo',
        value: quota.plannedCents,
        plannedCents: quota.plannedCents,
        executedCents,
        remainingCents: budgetRemaining(quota.plannedCents, executedCents),
        utilizationPercent: budgetUtilization(quota.plannedCents, executedCents),
        isAutomatic: true,
        monthsRemaining: quota.monthsRemaining,
        targetDate: goal.targetDate,
      });
    }

    savingsAssignments.sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }) || a.id.localeCompare(b.id));
    const assignments = [...spendingAssignments, ...savingsAssignments];
    return { id: header?.id ?? null, period, incomeCents, assignments,
      plannedCents: assignments.reduce((sum, item) => safeCents(sum + item.plannedCents), 0),
      executedCents: assignments.reduce((sum, item) => safeCents(sum + item.executedCents), 0),
      percentBasisPoints: assignments.filter((item) => item.mode === 'porcentaje').reduce((sum, item) => sum + item.value, 0) };
  });
}

type PersistInput = { target: BudgetTarget; targetId: string; mode: AssignmentMode; value: number };

export function persistBudgetAssignment(period: string, input: PersistInput, id?: string): Promise<string> {
  return databaseTransaction(async (db) => {
    const [year, month] = periodParts(period);
    const t = TABLES[input.target];
    let header = await db.getFirstAsync<{ id: string }>('SELECT id FROM presupuestos WHERE anio=? AND mes=?', [year, month]);
    let previousTable: typeof t | null = null;
    let previousRow: { targetId: string; createdAt: string } | null = null;
    if (id && header) for (const candidate of Object.values(TABLES)) {
      const old = await db.getFirstAsync<{ targetId: string; createdAt: string }>(
        `SELECT ${candidate.fk} AS targetId, creado_en AS createdAt FROM ${candidate.table} WHERE id=? AND presupuesto_id=?`, [id, header.id]);
      if (old) { previousTable = candidate; previousRow = old; break; }
    }
    if (id && !previousRow) throw new Error('La asignación ya no existe en este presupuesto.');
    const sameTarget = previousTable?.table === t.table && previousRow?.targetId === input.targetId;
    const valid = await db.getFirstAsync<{ id: string }>(`SELECT id FROM ${t.entity} WHERE id=?${sameTarget ? '' : ` AND ${t.active}=1`}${input.target === 'gasto' ? " AND tipo='gasto'" : ''}`, [input.targetId]);
    if (!valid) throw new Error('El destino debe estar activo y ser del tipo correcto.');
    const now = new Date().toISOString();
    if (!header) {
      header = { id: newId() };
      await db.runAsync('INSERT INTO presupuestos(id,anio,mes,creado_en,actualizado_en) VALUES(?,?,?,?,?)', [header.id, year, month, now, now]);
    }
    const assignmentId = id ?? newId();
    if (id && sameTarget) {
      await db.runAsync(`UPDATE ${t.table} SET tipo_asignacion=?,valor=?,actualizado_en=? WHERE id=?`,
        [input.mode, input.value, now, id]);
    } else {
      if (id && previousTable) await db.runAsync(`DELETE FROM ${previousTable.table} WHERE id=?`, [id]);
      await db.runAsync(`INSERT INTO ${t.table}(id,presupuesto_id,${t.fk},tipo_asignacion,valor,creado_en,actualizado_en) VALUES(?,?,?,?,?,?,?)`,
        [assignmentId, header.id, input.targetId, input.mode, input.value, previousRow?.createdAt ?? now, now]);
    }
    await db.runAsync('UPDATE presupuestos SET actualizado_en=? WHERE id=?', [now, header.id]);
    return assignmentId;
  });
}

export function deleteBudgetAssignment(id: string): Promise<void> {
  return databaseTransaction(async (db) => {
    let removed = false;
    for (const t of Object.values(TABLES)) {
      const result = await db.runAsync(`DELETE FROM ${t.table} WHERE id=?`, [id]);
      if (result.changes) { removed = true; break; }
    }
    if (!removed) throw new Error('La asignación ya no existe.');
  });
}

export function copyPreviousBudget(period: string, previous: string, overwrite: boolean): Promise<number> {
  return databaseTransaction(async (db) => {
    const [year, month] = periodParts(period);
    const [oldYear, oldMonth] = periodParts(previous);
    const source = await db.getFirstAsync<{ id: string }>('SELECT id FROM presupuestos WHERE anio=? AND mes=?', [oldYear, oldMonth]);
    if (!source) throw new Error('No hay presupuesto en el mes anterior.');
    const rules: { target: BudgetTarget; targetId: string; mode: AssignmentMode; value: number }[] = [];
    for (const target of ['gasto', 'general', 'meta'] as BudgetTarget[]) {
      const t = TABLES[target];
      const rows = await db.getAllAsync<{ targetId: string; mode: AssignmentMode; value: number }>(
        `SELECT a.${t.fk} AS targetId, a.tipo_asignacion AS mode, a.valor AS value
         FROM ${t.table} a JOIN ${t.entity} e ON e.id=a.${t.fk}
         WHERE a.presupuesto_id=? AND e.${t.active}=1`, [source.id]);
      rules.push(...rows.map((row) => ({ ...row, target })));
    }
    if (!rules.length) throw new Error('El presupuesto anterior no tiene asignaciones activas para copiar.');
    let destination = await db.getFirstAsync<{ id: string }>('SELECT id FROM presupuestos WHERE anio=? AND mes=?', [year, month]);
    const now = new Date().toISOString();
    if (!destination) {
      destination = { id: newId() };
      await db.runAsync('INSERT INTO presupuestos(id,anio,mes,creado_en,actualizado_en) VALUES(?,?,?,?,?)', [destination.id, year, month, now, now]);
    }
    let existing = 0;
    for (const t of Object.values(TABLES)) {
      const count = await db.getFirstAsync<{ total: number }>(`SELECT count(*) AS total FROM ${t.table} WHERE presupuesto_id=?`, [destination.id]);
      existing += count?.total ?? 0;
    }
    if (existing && !overwrite) throw new Error('Este mes ya tiene asignaciones. Confirma si deseas reemplazarlas.');
    if (existing) for (const t of Object.values(TABLES)) await db.runAsync(`DELETE FROM ${t.table} WHERE presupuesto_id=?`, [destination.id]);
    for (const rule of rules) {
      const t = TABLES[rule.target];
      await db.runAsync(`INSERT INTO ${t.table}(id,presupuesto_id,${t.fk},tipo_asignacion,valor,creado_en,actualizado_en) VALUES(?,?,?,?,?,?,?)`,
        [newId(), destination.id, rule.targetId, rule.mode, rule.value, now, now]);
    }
    await db.runAsync('UPDATE presupuestos SET actualizado_en=? WHERE id=?', [now, destination.id]);
    return rules.length;
  });
}
