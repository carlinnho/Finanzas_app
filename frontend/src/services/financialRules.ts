import type { AssignmentMode, FinancialSnapshot, SalaryDiscountInput, SalaryInput } from '../types/finance';
import { formatPeriodISO, isValidDate, isValidPeriod, nextPeriod } from '../utils/dates';
import { parseAmountToCents, parsePercentToBasisPoints, percentOfCents, safeCents } from '../utils/money';

export type CalculatedDiscount = { id?: string; concept: string; kind: 'fijo' | 'porcentaje'; value: number; amountCents: number };

export function parseNonNegativeCents(input: string): number {
  if (/^0+(?:[.,]0{1,2})?$/.test(input.trim())) return 0;
  return parseAmountToCents(input);
}

export function calculateSalary(input: SalaryInput): {
  grossCents: number; netCents: number; discountCents: number; discounts: CalculatedDiscount[];
} {
  const grossCents = parseAmountToCents(input.gross);
  if (!isValidDate(input.date)) throw new Error('Ingresa una fecha válida en formato AAAA-MM-DD.');
  if (input.afp.trim().length > 80 || input.description.length > 500) throw new Error('AFP o descripción demasiado larga.');
  const discounts = input.discounts.map((item: SalaryDiscountInput) => {
    const concept = item.concept.trim();
    if (!concept || concept.length > 80) throw new Error('Cada descuento necesita un concepto de hasta 80 caracteres.');
    const value = item.kind === 'fijo' ? parseNonNegativeCents(item.value) : parsePercentToBasisPoints(item.value);
    return { id: item.id, concept, kind: item.kind, value,
      amountCents: item.kind === 'fijo' ? value : percentOfCents(grossCents, value) };
  });
  const discountCents = discounts.reduce((total, discount) => safeCents(total + discount.amountCents), 0);
  const netCents = safeCents(grossCents - discountCents);
  if (netCents <= 0) throw new Error('El sueldo neto debe ser mayor que cero. Revisa los descuentos.');
  return { grossCents, netCents, discountCents, discounts };
}

export function calculatedAllocation(incomeCents: number, mode: AssignmentMode, value: number): number {
  return mode === 'fijo' ? value : percentOfCents(incomeCents, value);
}

export function budgetRemaining(plannedCents: number, executedCents: number): number {
  return safeCents(plannedCents - executedCents);
}

export function budgetUtilization(plannedCents: number, executedCents: number): number {
  return plannedCents > 0 ? executedCents / plannedCents * 100 : 0;
}

export function isoTimestampToLocalPeriod(timestamp: string | null | undefined): string | null {
  if (!timestamp) return null;
  const trimmed = timestamp.trim();
  if (isValidPeriod(trimmed)) return trimmed;
  if (isValidDate(trimmed)) return trimmed.slice(0, 7);
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatPeriodISO(parsed.getFullYear(), parsed.getMonth() + 1);
}

export function monthsBetweenPeriods(startPeriod: string, endPeriod: string): number {
  if (!isValidPeriod(startPeriod) || !isValidPeriod(endPeriod)) {
    throw new Error('Periodo inválido.');
  }
  const [startYear, startMonth] = startPeriod.split('-').map(Number);
  const [endYear, endMonth] = endPeriod.split('-').map(Number);
  return (endYear - startYear) * 12 + (endMonth - startMonth) + 1;
}

export type AutomaticGoalQuotaInput = {
  targetCents: number;
  balanceBeforePeriodCents: number;
  period: string;
  targetDate: string | null;
  startPeriod?: string | null;
};

export type AutomaticGoalQuota = {
  plannedCents: number;
  remainingCents: number;
  monthsRemaining: number;
  targetPeriod: string;
};

export function distributeGoalCents(remainingCents: number, totalMonths: number, monthIndex: number): number {
  const safeRemaining = safeCents(remainingCents);
  if (safeRemaining <= 0) return 0;
  if (!Number.isInteger(totalMonths) || totalMonths < 1) {
    throw new Error('La cantidad de meses debe ser un entero positivo.');
  }
  if (!Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex >= totalMonths) {
    throw new Error('Índice de mes fuera de rango.');
  }
  const remaining = BigInt(safeRemaining);
  const months = BigInt(totalMonths);
  const base = remaining / months;
  const remainder = remaining % months;
  const quota = base + (BigInt(monthIndex) < remainder ? 1n : 0n);
  return safeCents(Number(quota));
}

export function calculateAutomaticGoalQuota(input: AutomaticGoalQuotaInput): AutomaticGoalQuota | null {
  if (!input.targetDate || !isValidDate(input.targetDate) || !isValidPeriod(input.period)) {
    return null;
  }
  const targetPeriod = input.targetDate.slice(0, 7);
  if (input.startPeriod) {
    if (!isValidPeriod(input.startPeriod) || input.period < input.startPeriod) {
      return null;
    }
  }
  const monthsRemaining = monthsBetweenPeriods(input.period, targetPeriod);
  if (monthsRemaining < 1) {
    return null;
  }
  const safeTarget = safeCents(input.targetCents);
  const safeBalance = safeCents(input.balanceBeforePeriodCents);
  if (safeTarget <= 0) {
    return null;
  }
  const remainingCents = safeBalance >= safeTarget ? 0 : safeCents(safeTarget - safeBalance);
  if (remainingCents <= 0) {
    return null;
  }
  const plannedCents = distributeGoalCents(remainingCents, monthsRemaining, 0);
  return { plannedCents, remainingCents, monthsRemaining, targetPeriod };
}

export type ProjectedGoalQuotaInput = {
  targetCents: number;
  period: string;
  targetDate: string | null;
  startPeriod: string | null;
  nowPeriod: string;
  balanceBeforePeriodCents: number;
  balanceBeforeNowCents: number;
  actualBalanceEndOfNowCents: number;
  balanceBeforeStartCents?: number;
  manualNowPlannedCents?: number | null;
};

export function calculateProjectedGoalQuota(input: ProjectedGoalQuotaInput): AutomaticGoalQuota | null {
  if (!input.targetDate || !isValidDate(input.targetDate) || !isValidPeriod(input.period) || !isValidPeriod(input.nowPeriod)) {
    return null;
  }
  const targetPeriod = input.targetDate.slice(0, 7);
  if (input.startPeriod) {
    if (!isValidPeriod(input.startPeriod) || input.period < input.startPeriod) {
      return null;
    }
  }
  const monthsRemaining = monthsBetweenPeriods(input.period, targetPeriod);
  if (monthsRemaining < 1) {
    return null;
  }
  const safeTarget = safeCents(input.targetCents);
  if (safeTarget <= 0) {
    return null;
  }

  // Case A: Past or current month — readjust strictly from real balance prior to this period.
  if (input.period <= input.nowPeriod) {
    const safeBalance = safeCents(input.balanceBeforePeriodCents);
    const remainingCents = safeBalance >= safeTarget ? 0 : safeCents(safeTarget - safeBalance);
    if (remainingCents <= 0) return null;
    const plannedCents = distributeGoalCents(remainingCents, monthsRemaining, 0);
    return { plannedCents, remainingCents, monthsRemaining, targetPeriod };
  }

  // Case B1: Future month for a goal starting in the future.
  if (input.startPeriod && input.startPeriod > input.nowPeriod) {
    const safeBalanceStart = safeCents(input.balanceBeforeStartCents ?? 0);
    const remainingFromStart = safeBalanceStart >= safeTarget ? 0 : safeCents(safeTarget - safeBalanceStart);
    if (remainingFromStart <= 0) return null;
    const totalMonths = monthsBetweenPeriods(input.startPeriod, targetPeriod);
    const monthIndex = monthsBetweenPeriods(input.startPeriod, input.period) - 1;
    const plannedCents = distributeGoalCents(remainingFromStart, totalMonths, monthIndex);
    return { plannedCents, remainingCents: remainingFromStart, monthsRemaining, targetPeriod };
  }

  // Case B2: Future month for a goal already active in nowPeriod.
  const balanceBeforeNow = safeCents(input.balanceBeforeNowCents);
  const actualBalanceEndOfNow = safeCents(input.actualBalanceEndOfNowCents);
  let currentMonthPlannedCents: number;
  if (input.manualNowPlannedCents !== undefined && input.manualNowPlannedCents !== null) {
    currentMonthPlannedCents = safeCents(input.manualNowPlannedCents);
  } else {
    const remainingBeforeNow = balanceBeforeNow >= safeTarget ? 0 : safeCents(safeTarget - balanceBeforeNow);
    const monthsFromNow = monthsBetweenPeriods(input.nowPeriod, targetPeriod);
    currentMonthPlannedCents = remainingBeforeNow > 0 ? distributeGoalCents(remainingBeforeNow, monthsFromNow, 0) : 0;
  }
  const expectedBalanceAfterNow = Math.max(actualBalanceEndOfNow, safeCents(balanceBeforeNow + currentMonthPlannedCents));
  const remainingAfterNow = expectedBalanceAfterNow >= safeTarget ? 0 : safeCents(safeTarget - expectedBalanceAfterNow);
  if (remainingAfterNow <= 0) return null;
  const firstFuturePeriod = nextPeriod(input.nowPeriod);
  const futureMonths = monthsBetweenPeriods(firstFuturePeriod, targetPeriod);
  const monthIndex = monthsBetweenPeriods(firstFuturePeriod, input.period) - 1;
  const plannedCents = distributeGoalCents(remainingAfterNow, futureMonths, monthIndex);
  return { plannedCents, remainingCents: remainingAfterNow, monthsRemaining, targetPeriod };
}

export type LedgerEvent = {
  date: string;
  bucket: 'ingreso' | 'gasto' | 'general' | 'meta';
  amountCents: number;
  direction: 'aporte' | 'retiro' | null;
  entityKey: string | null;
};

export function eventAvailableDelta(event: LedgerEvent): number {
  if (event.bucket === 'ingreso') return event.amountCents;
  if (event.bucket === 'gasto') return -event.amountCents;
  return event.direction === 'aporte' ? -event.amountCents : event.amountCents;
}

export function calculateFinancialSnapshot(events: LedgerEvent[], period: string, today: string): FinancialSnapshot {
  const start = `${period}-01`;
  const end = period < today.slice(0, 7) ? `${nextMonth(period)}-01` : today;
  let previousAvailableCents = 0;
  let incomeCents = 0;
  let expenseCents = 0;
  let monthlyNetSavingsCents = 0;
  let generalSavingsCents = 0;
  let goalSavingsCents = 0;
  for (const event of events) {
    if (event.date > today || (period < today.slice(0, 7) && event.date >= end)) continue;
    const delta = eventAvailableDelta(event);
    if (event.date < start) previousAvailableCents = safeCents(previousAvailableCents + delta);
    else if (event.bucket === 'ingreso') incomeCents = safeCents(incomeCents + event.amountCents);
    else if (event.bucket === 'gasto') expenseCents = safeCents(expenseCents + event.amountCents);
    else monthlyNetSavingsCents = safeCents(monthlyNetSavingsCents - delta);
    if (event.bucket === 'general') generalSavingsCents = safeCents(generalSavingsCents - delta);
    if (event.bucket === 'meta') goalSavingsCents = safeCents(goalSavingsCents - delta);
  }
  const totalSavingsCents = safeCents(generalSavingsCents + goalSavingsCents);
  const monthSurplusCents = safeCents(incomeCents - expenseCents - monthlyNetSavingsCents);
  return {
    period, incomeCents, expenseCents, monthlyNetSavingsCents, monthSurplusCents,
    previousAvailableCents, availableCents: safeCents(previousAvailableCents + monthSurplusCents),
    generalSavingsCents, goalSavingsCents, totalSavingsCents,
  };
}

function nextMonth(period: string): string {
  const [year, month] = period.split('-').map(Number);
  return month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
}

type DailyState = { date: string; available: number; funds: Map<string, number>; contribution: boolean };

export function dailyLedger(events: LedgerEvent[]): DailyState[] {
  const sorted = [...events].sort((a, b) => a.date.localeCompare(b.date));
  const states: DailyState[] = [];
  let available = 0;
  const funds = new Map<string, number>();
  let index = 0;
  while (index < sorted.length) {
    const date = sorted[index].date;
    let contribution = false;
    while (index < sorted.length && sorted[index].date === date) {
      const event = sorted[index++];
      available = safeCents(available + eventAvailableDelta(event));
      if (event.entityKey) {
        const fundDelta = -eventAvailableDelta(event);
        funds.set(event.entityKey, safeCents((funds.get(event.entityKey) ?? 0) + fundDelta));
        if (event.direction === 'aporte') contribution = true;
      }
    }
    states.push({ date, available, funds: new Map(funds), contribution });
  }
  return states;
}

function availableAt(states: DailyState[], date: string): number {
  let result = 0;
  for (const state of states) {
    if (state.date > date) break;
    result = state.available;
  }
  return result;
}

export function validateSavingsTimeline(before: LedgerEvent[], after: LedgerEvent[], affectedDate: string): void {
  const previous = dailyLedger(before);
  const current = dailyLedger(after);
  for (const state of current) {
    for (const balance of state.funds.values()) {
      if (balance < 0) throw new Error('La operación dejaría un ahorro con saldo negativo en su historial.');
    }
  }
  const dates = new Set([
    ...previous.filter((state) => state.contribution && state.date >= affectedDate).map((state) => state.date),
    ...current.filter((state) => state.contribution && state.date >= affectedDate).map((state) => state.date),
  ]);
  for (const date of dates) {
    const oldAvailable = availableAt(previous, date);
    const newAvailable = availableAt(current, date);
    if (newAvailable < 0 && newAvailable < oldAvailable) {
      throw new Error('El aporte supera el saldo disponible o invalida aportes posteriores.');
    }
  }
}
