import { getSalaryDetail, persistSalary } from '../repositories/salary';
import type { SalaryDetail, SalaryInput } from '../types/finance';
import { calculateSalary } from './financialRules';

export { calculateSalary, parseNonNegativeCents } from './financialRules';

export function saveSalary(input: SalaryInput, id?: string): Promise<string> {
  const calculated = calculateSalary(input);
  return persistSalary({
    grossCents: calculated.grossCents, netCents: calculated.netCents,
    afp: input.afp.trim() || null, date: input.date, description: input.description.trim() || null,
    discounts: calculated.discounts.map(({ id: discountId, concept, kind, value }) => ({ id: discountId, concept, kind, value })),
  }, id);
}

export function readSalary(id: string): Promise<SalaryDetail | null> {
  return getSalaryDetail(id);
}
