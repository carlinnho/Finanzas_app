const assert = require('node:assert/strict');
const test = require('node:test');
const Module = require('node:module');
const { DatabaseSync } = require('node:sqlite');
const { randomUUID } = require('node:crypto');

// Expo's asynchronous SQLite surface backed by an isolated host SQLite database.
// Native module behavior and Android lifecycle still require device verification.
const native = new DatabaseSync(':memory:');
const db = {
  execAsync: async (sql) => native.exec(sql),
  runAsync: async (sql, params = []) => {
    const result = native.prepare(sql).run(...params);
    return { changes: Number(result.changes), lastInsertRowId: Number(result.lastInsertRowid) };
  },
  getFirstAsync: async (sql, params = []) => native.prepare(sql).get(...params) ?? null,
  getAllAsync: async (sql, params = []) => native.prepare(sql).all(...params),
  withTransactionAsync: async (action) => {
    native.exec('BEGIN');
    try { const result = await action(); native.exec('COMMIT'); return result; }
    catch (error) { native.exec('ROLLBACK'); throw error; }
  },
};
const originalLoad = Module._load;
Module._load = function(request, parent, main) {
  if (request === 'expo-sqlite') return { openDatabaseAsync: async () => db };
  if (request === 'expo-crypto') return { randomUUID };
  if (request === './security' && parent?.filename.endsWith('database\\connection.js')) return { openProtectedDatabase: async () => db };
  return originalLoad.call(this, request, parent, main);
};

const { initializeDatabase } = require('../.test-build/database/connection.js');
const { saveSalary, readSalary } = require('../.test-build/services/salary.js');
const { saveSavingsEntity, saveSavingsOperation, deleteSavingsOperation, listSavingsEntities, setSavingsEntityActive, savingsProgress } = require('../.test-build/services/savings.js');
const { getBudget, persistBudgetAssignment, deleteBudgetAssignment, copyPreviousBudget } = require('../.test-build/repositories/budgets.js');
const { getFinancialSnapshot } = require('../.test-build/repositories/ledger.js');
const { createMovement, deleteMovement } = require('../.test-build/repositories/movements.js');
const { getCurrency, changeCurrency } = require('../.test-build/repositories/settings.js');

test('real repositories apply migrations, salary, savings, budget and cascade atomically', async () => {
  await initializeDatabase();
  assert.equal(native.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table'").get().n, 15);
  assert.equal(native.prepare('PRAGMA user_version').get().user_version, 2);
  assert.equal(native.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  assert.equal((await getCurrency()), 'PEN');
  await initializeDatabase();
  assert.equal(native.prepare('SELECT count(*) AS n FROM categorias').get().n, 14);

  const salaryInput = { gross: '1000.00', afp: 'AFP Integra', date: '2026-01-02', description: 'Boleta', discounts: [
    { concept: 'Aporte', kind: 'porcentaje', value: '10.00' },
    { concept: 'Seguro', kind: 'fijo', value: '100.00' },
  ] };
  const salaryId = await saveSalary(salaryInput);
  let salary = await readSalary(salaryId);
  assert.equal(salary.movement.amountCents, 80000);
  assert.equal(salary.discounts.length, 2);
  const createdAt = salary.movement.createdAt;
  const originalDiscountIds = salary.discounts.map((item) => item.id).sort();
  await saveSalary({ ...salaryInput, gross: '1200.00', discounts: salary.discounts.map((item) => ({
    id: item.id, concept: item.concept, kind: item.kind, value: item.kind === 'fijo' ? '100.00' : '10.00',
  })) }, salaryId);
  salary = await readSalary(salaryId);
  assert.equal(salary.movement.amountCents, 98000);
  assert.equal(salary.movement.createdAt, createdAt);
  assert.deepEqual(salary.discounts.map((item) => item.id).sort(), originalDiscountIds);

  const external = native.prepare("SELECT id FROM categorias WHERE nombre='Ingreso externo'").get().id;
  const food = native.prepare("SELECT id FROM categorias WHERE nombre='Alimentación'").get().id;
  await createMovement({ categoryId: external, type: 'ingreso', amountCents: 10000, date: '2026-01-02', description: null });
  await createMovement({ categoryId: food, type: 'gasto', amountCents: 2500, date: '2026-01-03', description: null });
  const general = await saveSavingsEntity({ kind: 'general', name: 'Emergencia', description: '', icon: 'shield-outline', color: '#0F766E' });
  const goal = await saveSavingsEntity({ kind: 'meta', name: 'Viaje', description: '', icon: 'airplane', color: '#6366F1', target: '500.00' });
  const contribution = await saveSavingsOperation({ kind: 'general', entityId: general, type: 'aporte', amount: '300.00', date: '2026-01-04', description: '' });
  await saveSavingsOperation({ kind: 'meta', entityId: goal, type: 'aporte', amount: '200.00', date: '2026-01-05', description: '' });
  await assert.rejects(() => saveSavingsOperation({ kind: 'general', entityId: general, type: 'retiro', amount: '301.00', date: '2026-01-06', description: '' }), /saldo negativo/);
  await assert.rejects(() => saveSavingsOperation({ kind: 'general', entityId: general, type: 'aporte', amount: '600.00', date: '2026-01-06', description: '' }), /saldo disponible/);
  await assert.rejects(() => saveSavingsOperation({ kind: 'general', entityId: general, type: 'aporte', amount: '900.00', date: '2026-01-04', description: '' }, contribution), /saldo disponible/);
  assert.equal((await listSavingsEntities('general'))[0].balanceCents, 30000);
  assert.equal(savingsProgress(20000, 50000).percent, 40);

  const inactiveFund = await saveSavingsEntity({ kind: 'general', name: 'Sin saldo', description: '', icon: 'wallet-outline', color: '#0F766E' });
  const spendingId = await persistBudgetAssignment('2026-01', { target: 'gasto', targetId: food, mode: 'fijo', value: 5000 });
  const spendingCreatedAt = native.prepare('SELECT creado_en FROM presupuestos_gasto WHERE id=?').get(spendingId).creado_en;
  await persistBudgetAssignment('2026-01', { target: 'gasto', targetId: food, mode: 'fijo', value: 6000 }, spendingId);
  assert.equal(native.prepare('SELECT creado_en FROM presupuestos_gasto WHERE id=?').get(spendingId).creado_en, spendingCreatedAt);
  await persistBudgetAssignment('2026-01', { target: 'general', targetId: general, mode: 'porcentaje', value: 1000 });
  await persistBudgetAssignment('2026-01', { target: 'meta', targetId: goal, mode: 'fijo', value: 5000 });
  await persistBudgetAssignment('2026-01', { target: 'general', targetId: inactiveFund, mode: 'fijo', value: 1000 });
  let budget = await getBudget('2026-01');
  assert.equal(budget.incomeCents, 108000);
  assert.equal(budget.assignments.find((item) => item.target === 'general' && item.targetId === general).plannedCents, 10800);
  assert.equal(budget.assignments.find((item) => item.target === 'gasto').executedCents, 2500);
  assert.equal(budget.assignments.find((item) => item.target === 'gasto').plannedCents, 6000);
  await setSavingsEntityActive('general', inactiveFund, false);
  assert.equal(await copyPreviousBudget('2026-02', '2026-01', false), 3);
  assert.equal((await getBudget('2026-02')).assignments.length, 3);
  assert.equal((await getBudget('2026-02')).assignments.find((item) => item.target === 'general').plannedCents, 0);
  const copiedId = (await getBudget('2026-02')).assignments.find((item) => item.target === 'gasto').id;
  await deleteBudgetAssignment(copiedId);
  assert.equal((await getBudget('2026-02')).assignments.length, 2);
  await assert.rejects(() => copyPreviousBudget('2026-02', '2026-01', false), /Confirma/);
  assert.equal(await copyPreviousBudget('2026-02', '2026-01', true), 3);
  assert.equal((await getBudget('2026-02')).assignments.length, 3);

  let snapshot = await getFinancialSnapshot('2026-01');
  assert.equal(snapshot.availableCents, 55500);
  assert.equal(snapshot.totalSavingsCents, 50000);
  const withdrawal = await saveSavingsOperation({ kind: 'meta', entityId: goal, type: 'retiro', amount: '100.00', date: '2026-01-06', description: '' });
  assert.equal(savingsProgress((await listSavingsEntities('meta'))[0].balanceCents, 50000).percent, 20);
  assert.equal((await getFinancialSnapshot('2026-01')).availableCents, 65500);
  await deleteSavingsOperation('meta', withdrawal);
  assert.equal((await getFinancialSnapshot('2026-01')).availableCents, 55500);
  await setSavingsEntityActive('meta', goal, false);
  assert.equal((await getFinancialSnapshot('2026-01')).goalSavingsCents, 20000);
  await setSavingsEntityActive('meta', goal, true);
  await saveSalary({ ...salaryInput, gross: '1100.00' }, salaryId);
  budget = await getBudget('2026-01');
  assert.equal(budget.incomeCents, 99000);
  assert.equal(budget.assignments.find((item) => item.target === 'general' && item.targetId === general).plannedCents, 9900);
  snapshot = await getFinancialSnapshot('2026-01');
  assert.equal(snapshot.availableCents, 46500);
  await assert.rejects(() => changeCurrency('EUR'), /importes/);

  await deleteMovement(salaryId);
  assert.equal(await readSalary(salaryId), null);
  assert.equal(native.prepare('SELECT count(*) AS n FROM descuentos_sueldo WHERE movimiento_id=?').get(salaryId).n, 0);
  snapshot = await getFinancialSnapshot('2026-01');
  assert.equal(snapshot.availableCents, -42500);
  assert.equal((await getBudget('2026-01')).incomeCents, 10000);
  assert.deepEqual(native.prepare('PRAGMA foreign_key_check').all(), []);
});

test('scheduled savings goals auto-assign monthly budget quotas without breaking manual rules or copy', async () => {
  await initializeDatabase();
  const external = native.prepare("SELECT id FROM categorias WHERE nombre='Ingreso externo'").get().id;
  const food = native.prepare("SELECT id FROM categorias WHERE nombre='Alimentación'").get().id;

  // Ingresos suficientes en 2027-01 para permitir aportes a metas durante 2027.
  await createMovement({ categoryId: external, type: 'ingreso', amountCents: 500000, date: '2027-01-01', description: 'Base' });

  // Meta con fecha objetivo (5 meses: 2027-01 .. 2027-05, S/ 1,000.00)
  const laptopId = await saveSavingsEntity({
    kind: 'meta',
    name: 'Laptop nueva',
    description: '',
    icon: 'star-outline',
    color: '#6366F1',
    target: '1000.00',
    targetDate: '2027-05-31',
  });
  native.prepare('UPDATE metas_ahorro SET creado_en=? WHERE id=?').run('2027-01-05T12:00:00.000Z', laptopId);

  // Meta sin fecha objetivo -> no debe aparecer automáticamente
  const noDateId = await saveSavingsEntity({
    kind: 'meta',
    name: 'Fondo libre',
    description: '',
    icon: 'piggy-bank-outline',
    color: '#0F766E',
    target: '800.00',
  });
  native.prepare('UPDATE metas_ahorro SET creado_en=? WHERE id=?').run('2027-01-05T12:00:00.000Z', noDateId);

  // Meta archivada con fecha objetivo -> no debe aparecer automáticamente
  const archivedId = await saveSavingsEntity({
    kind: 'meta',
    name: 'Auto archivado',
    description: '',
    icon: 'shield-outline',
    color: '#16A34A',
    target: '600.00',
    targetDate: '2027-05-31',
  });
  native.prepare('UPDATE metas_ahorro SET creado_en=? WHERE id=?').run('2027-01-05T12:00:00.000Z', archivedId);
  await setSavingsEntityActive('meta', archivedId, false);

  // Antes del mes de inicio (2026-12) no debe generarse asignación automática
  const beforeStart = await getBudget('2026-12');
  assert.equal(beforeStart.assignments.some((item) => item.targetId === laptopId), false);

  // En 2027-01 NO existe cabecera en presupuestos, pero debe aparecer la cuota automática de S/ 200.00
  let jan = await getBudget('2027-01', undefined, '2027-01');
  assert.equal(jan.id, null);
  assert.equal(jan.assignments.length, 1);
  assert.equal(jan.assignments[0].id, `auto:meta:${laptopId}`);
  assert.equal(jan.assignments[0].isAutomatic, true);
  assert.equal(jan.assignments[0].mode, 'fijo');
  assert.equal(jan.assignments[0].plannedCents, 20000);
  assert.equal(jan.assignments[0].executedCents, 0);
  assert.equal(jan.assignments[0].monthsRemaining, 5);
  assert.equal(jan.assignments[0].targetDate, '2027-05-31');
  assert.equal(jan.plannedCents, 20000);
  assert.equal(jan.executedCents, 0);
  assert.equal(jan.assignments.some((item) => item.targetId === noDateId), false);
  assert.equal(jan.assignments.some((item) => item.targetId === archivedId), false);

  // Aporte menor al esperado en 2027-01 (S/ 100.00): ejecutado en enero = 100, reajuste en febrero = 900 / 4 = 225.00
  await saveSavingsOperation({ kind: 'meta', entityId: laptopId, type: 'aporte', amount: '100.00', date: '2027-01-15', description: 'Enero' });
  jan = await getBudget('2027-01', undefined, '2027-01');
  assert.equal(jan.assignments[0].plannedCents, 20000);
  assert.equal(jan.assignments[0].executedCents, 10000);
  assert.equal(jan.assignments[0].remainingCents, 10000);
  assert.equal(jan.executedCents, 10000);

  let feb = await getBudget('2027-02', undefined, '2027-02');
  const febLaptop = feb.assignments.find((item) => item.targetId === laptopId);
  assert.equal(febLaptop.isAutomatic, true);
  assert.equal(febLaptop.plannedCents, 22500);
  assert.equal(febLaptop.monthsRemaining, 4);

  // Aporte mayor al esperado en 2027-02 (S/ 600.00): en marzo faltan S/ 300.00 en 3 meses = S/ 100.00
  await saveSavingsOperation({ kind: 'meta', entityId: laptopId, type: 'aporte', amount: '600.00', date: '2027-02-10', description: 'Febrero' });
  let mar = await getBudget('2027-03', undefined, '2027-03');
  let marLaptop = mar.assignments.find((item) => item.targetId === laptopId);
  assert.equal(marLaptop.isAutomatic, true);
  assert.equal(marLaptop.plannedCents, 10000);
  assert.equal(marLaptop.monthsRemaining, 3);

  // Regla manual en presupuestos_metas sobrescribe la automática sin duplicarla
  const manualId = await persistBudgetAssignment('2027-03', { target: 'meta', targetId: laptopId, mode: 'fijo', value: 15000 });
  mar = await getBudget('2027-03', undefined, '2027-03');
  const marLaptopRows = mar.assignments.filter((item) => item.targetId === laptopId);
  assert.equal(marLaptopRows.length, 1);
  assert.equal(marLaptopRows[0].id, manualId);
  assert.equal(Boolean(marLaptopRows[0].isAutomatic), false);
  assert.equal(marLaptopRows[0].plannedCents, 15000);

  // Al eliminar la regla manual vuelve la asignación automática
  await deleteBudgetAssignment(manualId);
  mar = await getBudget('2027-03', undefined, '2027-03');
  marLaptop = mar.assignments.find((item) => item.targetId === laptopId);
  assert.equal(marLaptop.id, `auto:meta:${laptopId}`);
  assert.equal(marLaptop.isAutomatic, true);
  assert.equal(marLaptop.plannedCents, 10000);

  // copyPreviousBudget solo copia reglas persistidas y NO duplica asignaciones automáticas
  await persistBudgetAssignment('2027-03', { target: 'gasto', targetId: food, mode: 'fijo', value: 45000 });
  const copiedCount = await copyPreviousBudget('2027-04', '2027-03', false);
  assert.equal(copiedCount, 1);
  assert.equal(
    native.prepare('SELECT count(*) AS n FROM presupuestos_metas pm JOIN presupuestos p ON p.id=pm.presupuesto_id WHERE p.anio=2027 AND p.mes=4').get().n,
    0,
  );
  const apr = await getBudget('2027-04', undefined, '2027-04');
  const aprLaptopRows = apr.assignments.filter((item) => item.targetId === laptopId);
  assert.equal(aprLaptopRows.length, 1);
  assert.equal(aprLaptopRows[0].isAutomatic, true);
  assert.equal(aprLaptopRows[0].plannedCents, 15000); // 300.00 / 2 meses = 150.00
  assert.equal(apr.plannedCents, 60000); // 450.00 gasto + 150.00 meta automática

  // Si la meta se completa en marzo (aporte de S/ 300.00), en abril ya no genera cuota automática
  await saveSavingsOperation({ kind: 'meta', entityId: laptopId, type: 'aporte', amount: '300.00', date: '2027-03-20', description: 'Cierre' });
  const aprAfterComplete = await getBudget('2027-04', undefined, '2027-04');
  assert.equal(aprAfterComplete.assignments.some((item) => item.targetId === laptopId), false);
  assert.equal(aprAfterComplete.plannedCents, 45000);

  // Orden alfabético por nombre dentro de los destinos de ahorro (generales + metas automáticas)
  const alphaGoal = await saveSavingsEntity({
    kind: 'meta',
    name: 'Ahorro cámara',
    description: '',
    icon: 'star-outline',
    color: '#6366F1',
    target: '400.00',
    targetDate: '2027-06-30',
  });
  native.prepare('UPDATE metas_ahorro SET creado_en=? WHERE id=?').run('2027-01-01T12:00:00.000Z', alphaGoal);
  const generalZ = await saveSavingsEntity({
    kind: 'general',
    name: 'Zona reserva',
    description: '',
    icon: 'shield-outline',
    color: '#0F766E',
  });
  await persistBudgetAssignment('2027-04', { target: 'general', targetId: generalZ, mode: 'fijo', value: 10000 });
  const aprSorted = await getBudget('2027-04', undefined, '2027-04');
  const savingsNames = aprSorted.assignments.filter((item) => item.target !== 'gasto').map((item) => item.name);
  assert.deepEqual(savingsNames, ['Ahorro cámara', 'Zona reserva']);

  assert.equal(native.prepare('PRAGMA user_version').get().user_version, 2);
  assert.deepEqual(native.prepare('PRAGMA foreign_key_check').all(), []);
});

test('future budget projections stay stable without inflating quotas and readjust when time advances', async () => {
  await initializeDatabase();
  const external = native.prepare("SELECT id FROM categorias WHERE nombre='Ingreso externo'").get().id;
  await createMovement({ categoryId: external, type: 'ingreso', amountCents: 500000, date: '2026-12-01', description: 'Base dic' });

  // Meta de S/ 2,000.00 con fecha objetivo 2027-10-13 creada en 2026-12 (11 meses: dic 2026 .. oct 2027)
  const goalId = await saveSavingsEntity({
    kind: 'meta',
    name: 'Viaje Japón',
    description: '',
    icon: 'airplane',
    color: '#5C7CFF',
    target: '2000.00',
    targetDate: '2027-10-13',
  });
  native.prepare('UPDATE metas_ahorro SET creado_en=? WHERE id=?').run('2026-12-13T12:00:00.000Z', goalId);

  const periods = [
    '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05',
    '2027-06', '2027-07', '2027-08', '2027-09', '2027-10',
  ];

  // Con nowPeriod = '2026-12' y 0 aportes: 9 meses de 18182 + 2 meses de 18181 = 200000 exactos
  const quotasByPeriod = new Map();
  for (const period of periods) {
    const budget = await getBudget(period, undefined, '2026-12');
    const goalRow = budget.assignments.find((item) => item.targetId === goalId);
    assert.ok(goalRow, `Expected automatic assignment for ${period}`);
    assert.equal(goalRow.isAutomatic, true);
    quotasByPeriod.set(period, goalRow.plannedCents);
  }
  assert.equal(quotasByPeriod.get('2026-12'), 18182);
  assert.equal(quotasByPeriod.get('2027-01'), 18182);
  assert.equal(quotasByPeriod.get('2027-06'), 18182);
  assert.equal(quotasByPeriod.get('2027-10'), 18181);
  const totalProjected = Array.from(quotasByPeriod.values()).reduce((sum, cents) => sum + cents, 0);
  assert.equal(totalProjected, 200000);

  // Si el reloj avanza a nowPeriod = '2027-01' tras cerrar 2026-12 con S/ 0 ahorrados:
  // todos los 10 meses 2027-01..2027-10 se reajustan a S/ 200.00 (20000)
  for (const period of periods.slice(1)) {
    const budget = await getBudget(period, undefined, '2027-01');
    const goalRow = budget.assignments.find((item) => item.targetId === goalId);
    assert.equal(goalRow.plannedCents, 20000, `Expected 20000 for ${period} when nowPeriod is 2027-01`);
  }

  // Una asignación manual en nowPeriod ('2026-12') por S/ 400.00 afecta la proyección futura y no se duplica
  const manualDecId = await persistBudgetAssignment('2026-12', {
    target: 'meta',
    targetId: goalId,
    mode: 'fijo',
    value: 40000,
  });
  const decManual = await getBudget('2026-12', undefined, '2026-12');
  const decGoalRows = decManual.assignments.filter((item) => item.targetId === goalId);
  assert.equal(decGoalRows.length, 1);
  assert.equal(Boolean(decGoalRows[0].isAutomatic), false);
  assert.equal(decGoalRows[0].plannedCents, 40000);
  const janWithManualDec = await getBudget('2027-01', undefined, '2026-12');
  assert.equal(janWithManualDec.assignments.find((item) => item.targetId === goalId).plannedCents, 16000);
  const octWithManualDec = await getBudget('2027-10', undefined, '2026-12');
  assert.equal(octWithManualDec.assignments.find((item) => item.targetId === goalId).plannedCents, 16000);
  await deleteBudgetAssignment(manualDecId);

  // Si en 2026-12 el usuario aporta S/ 500.00 (más que la cuota de S/ 181.82):
  // 2026-12 muestra ejecutado 50000 de 18182, y 2027-01..2027-10 proyectan S/ 150.00 (15000)
  await saveSavingsOperation({
    kind: 'meta',
    entityId: goalId,
    type: 'aporte',
    amount: '500.00',
    date: '2026-12-15',
    description: 'Bono diciembre',
  });
  const decAfterContribution = await getBudget('2026-12', undefined, '2026-12');
  const decGoal = decAfterContribution.assignments.find((item) => item.targetId === goalId);
  assert.equal(decGoal.plannedCents, 18182);
  assert.equal(decGoal.executedCents, 50000);
  const janAfterContribution = await getBudget('2027-01', undefined, '2026-12');
  assert.equal(janAfterContribution.assignments.find((item) => item.targetId === goalId).plannedCents, 15000);
  const octAfterContribution = await getBudget('2027-10', undefined, '2026-12');
  assert.equal(octAfterContribution.assignments.find((item) => item.targetId === goalId).plannedCents, 15000);
});
