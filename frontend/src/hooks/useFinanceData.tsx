import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import { getCurrency } from '../repositories/settings';
import type { CurrencyCode } from '../types/finance';

type FinanceDataContextValue = {
  currency: CurrencyCode;
  revision: number;
  notifyChanged: () => void;
  refreshCurrency: () => Promise<void>;
};

const FinanceDataContext = createContext<FinanceDataContextValue | null>(null);

export function FinanceDataProvider({ initialCurrency, children }: { initialCurrency: CurrencyCode; children: ReactNode }) {
  const [currency, setCurrency] = useState(initialCurrency);
  const [revision, setRevision] = useState(0);
  const notifyChanged = useCallback(() => setRevision((value) => value + 1), []);
  const refreshCurrency = useCallback(async () => {
    setCurrency(await getCurrency());
    notifyChanged();
  }, [notifyChanged]);
  const value = useMemo(() => ({ currency, revision, notifyChanged, refreshCurrency }), [currency, revision, notifyChanged, refreshCurrency]);
  return <FinanceDataContext.Provider value={value}>{children}</FinanceDataContext.Provider>;
}

export function useFinanceData(): FinanceDataContextValue {
  const value = useContext(FinanceDataContext);
  if (!value) throw new Error('FinanceDataProvider no está disponible.');
  return value;
}
