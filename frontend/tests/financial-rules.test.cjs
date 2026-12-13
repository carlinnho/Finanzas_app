const assert = require('node:assert/strict');
const test = require('node:test');
const {
  calculateSalary, calculatedAllocation, calculateFinancialSnapshot, dailyLedger,
  validateSavingsTimeline, budgetRemaining, budgetUtilization,
  monthsBetweenPeriods, distributeGoalCents, calculateAutomaticGoalQuota, calculateProjectedGoalQuota,
} = require('../.test-build/services/financialRules.js');
const { parsePercentToBasisPoints, percentOfCents } = require('../.test-build/utils/money.js');

function event(date, bucket, amountCents, direction = null, entityKey = null) {
  return { date, bucket, amountCents, direction, entityKey };
}

test('salary discounts use the gross base, half-up rounding and one net income', () => {
  const salary = calculateSalary({ gross: '1234.56', afp: 'AFP Integra', date: '2026-12-08', description: '', discounts: [
    { concept: 'Aporte', kind: 'porcentaje', value: '1.25' },
    { concept: 'Seguro', kind: 'fijo', value: '20.00' },
  ] });
  assert.equal(salary.grossCents, 123456);
  assert.deepEqual(salary.discounts.map((item) => item.amountCents), [1543, 2000]);
  assert.equal(salary.netCents, 119913);
  assert.equal(percentOfCents(101, 50), 1);
  assert.equal(parsePercentToBasisPoints('100.00'), 10000);
  assert.throws(() => parsePercentToBasisPoints('100.01'));
  assert.throws(() => calculateSalary({ gross: '10', afp: '', date: '2026-12-08', description: '', discounts: [
    { concept: 'Todo', kind: 'fijo', value: '10' },
  ] }));
});

test('savings mutations reject negative fund history and invalid later contributions', () => {
  const before = [
    event('2026-01-01', 'ingreso', 10000),
    event('2026-01-02', 'general', 5000, 'aporte', 'general:a'),
    event('2026-01-03', 'gasto', 3000),
    event('2026-01-04', 'general', 2000, 'aporte', 'general:a'),
  ];
  assert.equal(dailyLedger(before).at(-1).available, 0);
  assert.throws(() => validateSavingsTimeline(before, [...before, event('2026-01-04', 'general', 1, 'aporte', 'general:a')], '2026-01-04'), /saldo disponible/);
  assert.throws(() => validateSavingsTimeline(before, [...before, event('2026-01-03', 'general', 8000, 'retiro', 'general:a')], '2026-01-03'), /saldo negativo/);
  assert.throws(() => validateSavingsTimeline(before, before.map((item, index) => index === 1 ? { ...item, amountCents: 6000 } : item), '2026-01-02'), /posteriores/);
  assert.doesNotThrow(() => validateSavingsTimeline(before, before.filter((_, index) => index !== 1), '2026-01-02'));
  const dependent = [event('2026-02-01', 'ingreso', 10000),
    event('2026-02-02', 'general', 8000, 'aporte', 'general:a'),
    event('2026-02-03', 'general', 3000, 'retiro', 'general:a'),
    event('2026-02-04', 'meta', 4000, 'aporte', 'meta:b')];
  assert.throws(() => validateSavingsTimeline(dependent, dependent.filter((_, index) => index !== 2), '2026-02-03'), /posteriores/);
});

test('goals can exceed their target and reopen after a withdrawal', () => {
  const balance = [event('2026-01-01', 'ingreso', 30000), event('2026-01-02', 'meta', 12000, 'aporte', 'meta:a')];
  assert.equal(dailyLedger(balance).at(-1).funds.get('meta:a'), 12000);
  const reopened = [...balance, event('2026-01-03', 'meta', 3000, 'retiro', 'meta:a')];
  assert.equal(dailyLedger(reopened).at(-1).funds.get('meta:a'), 9000);
});

test('budget percentages recalculate from monthly net income without moving cash', () => {
  assert.equal(calculatedAllocation(110000, 'porcentaje', 1250), 13750);
  assert.equal(calculatedAllocation(120000, 'porcentaje', 1250), 15000);
  assert.equal(calculatedAllocation(110000, 'fijo', 5000), 5000);
  assert.equal(budgetRemaining(5000, 6000), -1000);
  assert.equal(budgetUtilization(5000, -1000), -20);
});

test('historical dashboard carries available balance without future events or double counting', () => {
  const events = [
    event('2026-01-05', 'ingreso', 100000), event('2026-01-10', 'gasto', 20000),
    event('2026-01-11', 'general', 30000, 'aporte', 'general:a'),
    event('2026-02-02', 'ingreso', 50000), event('2026-02-03', 'gasto', 10000),
    event('2026-02-04', 'meta', 20000, 'aporte', 'meta:a'),
    event('2026-02-05', 'general', 5000, 'retiro', 'general:a'),
    event('2026-03-01', 'ingreso', 999999),
  ];
  const snapshot = calculateFinancialSnapshot(events, '2026-02', '2026-04-10');
  assert.equal(snapshot.previousAvailableCents, 50000);
  assert.equal(snapshot.incomeCents, 50000);
  assert.equal(snapshot.expenseCents, 10000);
  assert.equal(snapshot.monthlyNetSavingsCents, 15000);
  assert.equal(snapshot.monthSurplusCents, 25000);
  assert.equal(snapshot.generalSavingsCents, 25000);
  assert.equal(snapshot.goalSavingsCents, 20000);
  assert.equal(snapshot.totalSavingsCents, 45000);
  assert.equal(snapshot.availableCents, 75000);
  assert.equal(snapshot.availableCents, snapshot.previousAvailableCents + snapshot.monthSurplusCents);
  const current = calculateFinancialSnapshot(events, '2026-02', '2026-02-03');
  assert.equal(current.monthlyNetSavingsCents, 0);
  assert.equal(current.availableCents, 90000);
});

test('automatic goal quota uses exact BigInt ceiling division and boundary rules', () => {
  assert.equal(monthsBetweenPeriods('2026-01', '2026-10'), 10);
  assert.equal(monthsBetweenPeriods('2026-06', '2026-10'), 5);
  assert.equal(monthsBetweenPeriods('2026-10', '2026-10'), 1);
  assert.equal(monthsBetweenPeriods('2026-12', '2027-01'), 2);
  assert.equal(monthsBetweenPeriods('2026-11', '2026-10'), 0);

  // S/ 2,000.00 en 10 meses = S/ 200.00
  assert.deepEqual(
    calculateAutomaticGoalQuota({
      targetCents: 200000,
      balanceBeforePeriodCents: 0,
      period: '2026-01',
      targetDate: '2026-10-31',
      startPeriod: '2026-01',
    }),
    { plannedCents: 20000, remainingCents: 200000, monthsRemaining: 10, targetPeriod: '2026-10' },
  );

  // S/ 2,000.00 en 5 meses = S/ 400.00
  assert.deepEqual(
    calculateAutomaticGoalQuota({
      targetCents: 200000,
      balanceBeforePeriodCents: 0,
      period: '2026-06',
      targetDate: '2026-10-15',
      startPeriod: '2026-01',
    }),
    { plannedCents: 40000, remainingCents: 200000, monthsRemaining: 5, targetPeriod: '2026-10' },
  );

  // División no exacta con redondeo techo: S/ 100.00 en 3 meses -> 33.34, 33.33, 33.33
  const month1 = calculateAutomaticGoalQuota({
    targetCents: 10000,
    balanceBeforePeriodCents: 0,
    period: '2026-01',
    targetDate: '2026-03-31',
  });
  assert.equal(month1.plannedCents, 3334);
  const month2 = calculateAutomaticGoalQuota({
    targetCents: 10000,
    balanceBeforePeriodCents: 3334,
    period: '2026-02',
    targetDate: '2026-03-31',
  });
  assert.equal(month2.plannedCents, 3333);
  const month3 = calculateAutomaticGoalQuota({
    targetCents: 10000,
    balanceBeforePeriodCents: 6667,
    period: '2026-03',
    targetDate: '2026-03-31',
  });
  assert.equal(month3.plannedCents, 3333);
  assert.equal(month1.plannedCents + month2.plannedCents + month3.plannedCents, 10000);

  // Último mes exacto asigna todo lo que falte
  assert.deepEqual(
    calculateAutomaticGoalQuota({
      targetCents: 50000,
      balanceBeforePeriodCents: 42655,
      period: '2026-08',
      targetDate: '2026-08-05',
    }),
    { plannedCents: 7345, remainingCents: 7345, monthsRemaining: 1, targetPeriod: '2026-08' },
  );

  // Meta ya cumplida -> null
  assert.equal(
    calculateAutomaticGoalQuota({
      targetCents: 50000,
      balanceBeforePeriodCents: 50000,
      period: '2026-05',
      targetDate: '2026-08-05',
    }),
    null,
  );
  assert.equal(
    calculateAutomaticGoalQuota({
      targetCents: 50000,
      balanceBeforePeriodCents: 65000,
      period: '2026-05',
      targetDate: '2026-08-05',
    }),
    null,
  );

  // Fecha pasada -> null
  assert.equal(
    calculateAutomaticGoalQuota({
      targetCents: 50000,
      balanceBeforePeriodCents: 0,
      period: '2026-09',
      targetDate: '2026-08-31',
    }),
    null,
  );

  // Periodo anterior al inicio de la meta o sin fecha objetivo -> null
  assert.equal(
    calculateAutomaticGoalQuota({
      targetCents: 50000,
      balanceBeforePeriodCents: 0,
      period: '2026-02',
      targetDate: '2026-08-31',
      startPeriod: '2026-03',
    }),
    null,
  );
  assert.equal(
    calculateAutomaticGoalQuota({
      targetCents: 50000,
      balanceBeforePeriodCents: 0,
      period: '2026-03',
      targetDate: null,
    }),
    null,
  );
});

test('distributeGoalCents distributes exact cents with zero drift across all months', () => {
  const elevenMonths = Array.from({ length: 11 }, (_, idx) => distributeGoalCents(200000, 11, idx));
  assert.deepEqual(elevenMonths, [18182, 18182, 18182, 18182, 18182, 18182, 18182, 18182, 18182, 18181, 18181]);
  assert.equal(elevenMonths.reduce((a, b) => a + b, 0), 200000);

  const tenMonths = Array.from({ length: 10 }, (_, idx) => distributeGoalCents(200000, 10, idx));
  assert.deepEqual(tenMonths, Array(10).fill(20000));
  assert.equal(tenMonths.reduce((a, b) => a + b, 0), 200000);

  const threeMonths = Array.from({ length: 3 }, (_, idx) => distributeGoalCents(10000, 3, idx));
  assert.deepEqual(threeMonths, [3334, 3333, 3333]);
  assert.equal(threeMonths.reduce((a, b) => a + b, 0), 10000);

  assert.equal(distributeGoalCents(0, 5, 0), 0);
  assert.throws(() => distributeGoalCents(100, 0, 0));
  assert.throws(() => distributeGoalCents(100, 3, 3));

  // Subcase B1: future goal starting after nowPeriod distributes evenly from startPeriod
  const futureStartFirst = calculateProjectedGoalQuota({
    targetCents: 10000,
    period: '2027-02',
    targetDate: '2027-04-30',
    startPeriod: '2027-02',
    nowPeriod: '2026-12',
    balanceBeforePeriodCents: 0,
    balanceBeforeNowCents: 0,
    actualBalanceEndOfNowCents: 0,
  });
  const futureStartLast = calculateProjectedGoalQuota({
    targetCents: 10000,
    period: '2027-04',
    targetDate: '2027-04-30',
    startPeriod: '2027-02',
    nowPeriod: '2026-12',
    balanceBeforePeriodCents: 0,
    balanceBeforeNowCents: 0,
    actualBalanceEndOfNowCents: 0,
  });
  assert.equal(futureStartFirst.plannedCents, 3334);
  assert.equal(futureStartLast.plannedCents, 3333);
});
