import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { initializeDatabase } from '../database/connection';
import { MissingDatabaseKeyError } from '../database/security';
import { startAutomaticBackup } from '../services/automaticBackup';
import { FinanceDataProvider } from '../hooks/useFinanceData';
import { getCurrency } from '../repositories/settings';
import { colors } from '../theme';
import type { CurrencyCode } from '../types/finance';
import { ActionButton } from './ActionButton';
import { AppText } from './AppText';
import { DatabaseRecovery } from './DatabaseRecovery';

type State = { status: 'loading' } | { status: 'error'; message: string; recoverable: boolean } | { status: 'ready'; currency: CurrencyCode };

export function DatabaseGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  const retry = useCallback(() => {
    if (typeof __DEV__ !== 'undefined' && __DEV__) console.info('[database] reintento solicitado');
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await initializeDatabase();
        const currency = await getCurrency();
        if (active) setState({ status: 'ready', currency });
      } catch (error) {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'No se pudo abrir la base de datos.', recoverable: error instanceof MissingDatabaseKeyError });
      }
    })();
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    if (state.status === 'ready') return startAutomaticBackup();
  }, [state.status]);

  if (state.status === 'ready') {
    return <FinanceDataProvider initialCurrency={state.currency}>{children}</FinanceDataProvider>;
  }
  if (state.status === 'error' && state.recoverable) {
    return <SafeAreaView style={styles.safe}><DatabaseRecovery onRecovered={retry} /></SafeAreaView>;
  }
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <AppText variant="headline">Mis Finanzas</AppText>
        {state.status === 'loading' ? <ActivityIndicator color={colors.primary} /> : null}
        <AppText muted style={styles.message}>{state.status === 'loading' ? 'Preparando datos locales…' : state.message}</AppText>
        {state.status === 'error' ? <ActionButton title="Reintentar" onPress={retry} /> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  center: { alignItems: 'center', flex: 1, gap: 16, justifyContent: 'center', padding: 24 },
  message: { textAlign: 'center' },
});
