export type CurrencyCode = 'PEN' | 'USD' | 'EUR';
export type MovementType = 'ingreso' | 'gasto';

export type Category = {
  id: string;
  name: string;
  type: MovementType;
  icon: string;
  color: string;
  systemCode: string | null;
  active: 0 | 1;
  createdAt: string;
  updatedAt: string;
};

export type Movement = {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  categoryActive: 0 | 1;
  type: MovementType;
  amountCents: number;
  description: string | null;
  date: string;
  createdAt: string;
  updatedAt: string;
  hasSalaryDetails: 0 | 1;
};

export type MovementInput = {
  categoryId: string;
  amount: string;
  date: string;
  description: string;
  type: MovementType;
};

export type MovementFilters = {
  type?: MovementType;
  categoryId?: string;
  period?: string;
  search?: string;
};

export type MonthlyTotals = { incomeCents: number; expenseCents: number };
export type ExpenseTotal = { categoryId: string; categoryName: string; color: string; amountCents: number };

export type DiscountKind = 'fijo' | 'porcentaje';
export type SalaryDiscount = { id: string; concept: string; kind: DiscountKind; value: number };
export type SalaryDetail = { movement: Movement; grossCents: number; afp: string | null; discounts: SalaryDiscount[] };
export type SalaryDiscountInput = { id?: string; concept: string; kind: DiscountKind; value: string };
export type SalaryInput = { gross: string; afp: string; date: string; description: string; discounts: SalaryDiscountInput[] };

export type SavingsKind = 'general' | 'meta';
export type SavingsOperationKind = 'aporte' | 'retiro';
export type SavingsEntity = {
  id: string; kind: SavingsKind; name: string; description: string | null; icon: string; color: string;
  active: 0 | 1; targetCents: number | null; targetDate: string | null; balanceCents: number;
  createdAt: string; updatedAt: string;
};
export type SavingsOperation = {
  id: string; entityId: string; kind: SavingsKind; type: SavingsOperationKind;
  amountCents: number; description: string | null; date: string; createdAt: string; updatedAt: string;
};
export type SavingsEntityInput = { kind: SavingsKind; name: string; description: string; icon: string; color: string; target?: string; targetDate?: string };
export type SavingsOperationInput = { kind: SavingsKind; entityId: string; type: SavingsOperationKind; amount: string; description: string; date: string };

export type BudgetTarget = 'gasto' | 'general' | 'meta';
export type AssignmentMode = 'fijo' | 'porcentaje';
export type BudgetAssignment = {
  id: string; target: BudgetTarget; targetId: string; name: string; icon: string; color: string;
  mode: AssignmentMode; value: number; plannedCents: number; executedCents: number;
  remainingCents: number; utilizationPercent: number;
  isAutomatic?: boolean; monthsRemaining?: number; targetDate?: string | null;
};
export type Budget = { id: string | null; period: string; incomeCents: number; assignments: BudgetAssignment[];
  plannedCents: number; executedCents: number; percentBasisPoints: number };
export type BudgetAssignmentInput = { target: BudgetTarget; targetId: string; mode: AssignmentMode; value: string };

export type FinancialSnapshot = {
  period: string; incomeCents: number; expenseCents: number; monthlyNetSavingsCents: number;
  monthSurplusCents: number; previousAvailableCents: number; availableCents: number;
  generalSavingsCents: number; goalSavingsCents: number; totalSavingsCents: number;
};
export type FinancialActivity = {
  id: string; title: string; description: string | null; date: string; amountCents: number;
  icon: string; bucket: 'ingreso' | 'gasto' | 'general' | 'meta'; direction: SavingsOperationKind | null;
};
