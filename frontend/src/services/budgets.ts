import { copyPreviousBudget, deleteBudgetAssignment, getBudget, persistBudgetAssignment } from '../repositories/budgets';
import type { BudgetAssignmentInput } from '../types/finance';
import { isValidPeriod, previousPeriod } from '../utils/dates';
import { parsePercentToBasisPoints } from '../utils/money';
import { parseNonNegativeCents } from './financialRules';

export { copyPreviousBudget, deleteBudgetAssignment, getBudget };
export { calculatedAllocation, budgetRemaining, budgetUtilization } from './financialRules';

export function saveBudgetAssignment(period: string, input: BudgetAssignmentInput, id?: string): Promise<string> {
  if (!isValidPeriod(period)) throw new Error('Periodo inválido.');
  if (!input.targetId) throw new Error('Selecciona una categoría, ahorro o meta.');
  const value = input.mode === 'fijo' ? parseNonNegativeCents(input.value) : parsePercentToBasisPoints(input.value);
  return persistBudgetAssignment(period, { ...input, value }, id);
}

export function copyBudgetFromPrevious(period: string, overwrite: boolean): Promise<number> {
  if (!isValidPeriod(period) || period === '0001-01') throw new Error('No existe un mes anterior válido.');
  return copyPreviousBudget(period, previousPeriod(period), overwrite);
}
