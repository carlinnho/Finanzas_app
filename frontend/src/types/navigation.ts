export type RootStackParamList = {
  Dashboard: undefined;
  History: undefined;
  Budget: undefined;
  Savings: undefined;
  Expense: { movementId?: string } | undefined;
  Income: { movementId?: string } | undefined;
  Salary: { movementId?: string } | undefined;
  Categories: undefined;
  Settings: undefined;
};

export type MainTab = 'Dashboard' | 'History' | 'Budget' | 'Savings';
