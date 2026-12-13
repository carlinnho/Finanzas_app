import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ActionButton } from '../components/ActionButton';
import { AppIcon } from '../components/AppIcon';
import { AppText } from '../components/AppText';
import { BackupSettings } from '../components/BackupSettings';
import { InfoBanner } from '../components/InfoBanner';
import { PageHeader } from '../components/PageHeader';
import { ScreenLayout } from '../components/ScreenLayout';
import { SurfaceCard } from '../components/SurfaceCard';
import { useFinanceData } from '../hooks/useFinanceData';
import { canChangeCurrency } from '../repositories/settings';
import { saveCurrency } from '../services/finance';
import { colors } from '../theme';
import type { CurrencyCode } from '../types/finance';

const currencies: { code: CurrencyCode; title: string; detail: string }[] = [
  { code: 'PEN', title: 'Sol peruano (PEN)', detail: 'Símbolo S/ · Predeterminada' },
  { code: 'USD', title: 'Dólar estadounidense (USD)', detail: 'Símbolo $' },
  { code: 'EUR', title: 'Euro (EUR)', detail: 'Símbolo €' },
];

export function SettingsScreen({ onLock }: { onLock: () => void }) {
  const { currency, revision, refreshCurrency } = useFinanceData();
  const [canChange, setCanChange] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    canChangeCurrency().then((allowed) => {
      if (active) { setCanChange(allowed); setLoading(false); setError(null); }
    }).catch((cause) => {
      if (active) { setLoading(false); setError(cause instanceof Error ? cause.message : 'No se pudo comprobar la moneda.'); }
    });
    return () => { active = false; };
  // Revision re-checks the currency lock after any financial change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision]));

  const choose = async (code: CurrencyCode) => {
    if (code === currency || busy.current) return;
    if (!canChange) {
      Alert.alert('Moneda bloqueada', 'Ya existen importes registrados. No es posible reinterpretarlos en otra moneda.');
      return;
    }
    busy.current = true;
    try {
      await saveCurrency(code);
      await refreshCurrency();
    } catch (cause) {
      Alert.alert('No se pudo cambiar la moneda', cause instanceof Error ? cause.message : 'Inténtalo nuevamente.');
    } finally {
      busy.current = false;
    }
  };

  return (
    <ScreenLayout>
      <PageHeader title="Configuración" back />
      <View style={styles.sections}>
        <View style={styles.section}>
          <AppText variant="title">Moneda principal</AppText>
          {loading ? <AppText muted>Comprobando configuración…</AppText> : null}
          {error ? <InfoBanner text={error} tone="expense" /> : null}
          {!loading && !error ? (
            <SurfaceCard style={styles.currencyCard}>
              {currencies.map((item, index) => (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: currency === item.code, disabled: !canChange && currency !== item.code }}
                  key={item.code}
                  onPress={() => void choose(item.code)}
                  style={[
                    styles.currencyRow,
                    index === currencies.length - 1 && styles.lastRow,
                    !canChange && currency !== item.code && styles.lockedRow,
                  ]}
                >
                  <View style={styles.flex}>
                    <AppText variant="label">{item.title}</AppText>
                    <AppText variant="small" muted>{item.detail}</AppText>
                  </View>
                  <View style={[styles.radio, currency === item.code && styles.radioSelected]}>
                    {currency === item.code ? <View style={styles.radioDot} /> : null}
                  </View>
                </Pressable>
              ))}
            </SurfaceCard>
          ) : null}
          <AppText variant="small" muted>
            {canChange
              ? 'La moneda se guarda en este dispositivo. No se realizan conversiones automáticas.'
              : 'El cambio de moneda está bloqueado porque ya existen importes registrados.'}
          </AppText>
        </View>

        <View style={styles.section}>
          <AppText variant="title">Seguridad</AppText>
          <SurfaceCard style={styles.security}>
            <View style={styles.securityRow}>
              <View style={styles.icon}>
                <AppIcon name="fingerprint" color={colors.primary} size={20} />
              </View>
              <View style={styles.flex}>
                <AppText variant="label">Bloqueo biométrico</AppText>
                <AppText variant="small" muted>Solicitar seguridad de Android al abrir la app</AppText>
              </View>
              <AppIcon name="check-circle" color={colors.income} size={22} />
            </View>
            <ActionButton
              compact
              title="Bloquear aplicación ahora"
              icon="lock-outline"
              variant="outline"
              onPress={onLock}
            />
          </SurfaceCard>
        </View>

        <View style={styles.section}>
          <AppText variant="title">Respaldo en la nube</AppText>
          <BackupSettings />
        </View>
      </View>
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 20 },
  section: { gap: 10 },
  currencyCard: { paddingHorizontal: 16, paddingVertical: 0 },
  currencyRow: { alignItems: 'center', borderBottomColor: colors.outlineVariant, borderBottomWidth: 1, flexDirection: 'row', gap: 12, paddingVertical: 14 },
  lastRow: { borderBottomWidth: 0 },
  lockedRow: { opacity: 0.6 },
  radio: { alignItems: 'center', backgroundColor: colors.background, borderColor: colors.outline, borderRadius: 99, borderWidth: 2, height: 22, justifyContent: 'center', width: 22 },
  radioSelected: { borderColor: colors.primary },
  radioDot: { backgroundColor: colors.primary, borderRadius: 99, height: 10, width: 10 },
  security: { gap: 16 },
  securityRow: { alignItems: 'center', flexDirection: 'row', gap: 12 },
  icon: { alignItems: 'center', backgroundColor: colors.primaryContainer, borderRadius: 99, height: 40, justifyContent: 'center', width: 40 },
  flex: { flex: 1 },
});
