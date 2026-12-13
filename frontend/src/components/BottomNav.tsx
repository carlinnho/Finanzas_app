import { CommonActions } from '@react-navigation/native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAppNavigation } from '../navigation/useAppNavigation';
import { colors, radii } from '../theme';
import type { MainTab, RootStackParamList } from '../types/navigation';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';

type BottomNavProps = { active: MainTab };
type TabRoute = { name: MainTab; label: string; icon: string; activeIcon: string };

const tabs: TabRoute[] = [
  { name: 'Dashboard', label: 'Inicio', icon: 'home-outline', activeIcon: 'home' },
  { name: 'History', label: 'Historial', icon: 'receipt-text-outline', activeIcon: 'receipt-text' },
  { name: 'Budget', label: 'Presupuesto', icon: 'chart-pie', activeIcon: 'chart-pie' },
  { name: 'Savings', label: 'Ahorros', icon: 'piggy-bank-outline', activeIcon: 'piggy-bank' },
];

export function BottomNav({ active }: BottomNavProps) {
  const navigation = useAppNavigation();
  const [open, setOpen] = useState(false);

  const go = (name: keyof RootStackParamList) => {
    setOpen(false);
    navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name }] }));
  };

  const goForm = (name: 'Expense' | 'Income' | 'Salary') => {
    setOpen(false);
    navigation.navigate(name);
  };

  return (
    <>
      <View accessibilityRole="tablist" style={styles.bar}>
        {tabs.slice(0, 2).map((tab) => (
          <Tab key={tab.name} tab={tab} active={active === tab.name} onPress={() => go(tab.name)} />
        ))}
        <View style={styles.registerSlot}>
          <Pressable accessibilityLabel="Registrar movimiento" accessibilityRole="button" onPress={() => setOpen(true)} style={({ pressed }) => [styles.register, pressed && styles.pressed]}>
            <AppIcon name="plus" color={colors.cta} size={28} />
          </Pressable>
        </View>
        {tabs.slice(2).map((tab) => (
          <Tab key={tab.name} tab={tab} active={active === tab.name} onPress={() => go(tab.name)} />
        ))}
      </View>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={styles.modalSafe} edges={['bottom']}>
          <Pressable accessibilityLabel="Cerrar menú" style={styles.scrim} onPress={() => setOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.sheetHeading}>
              <AppText variant="title">¿Qué deseas registrar?</AppText>
              <Pressable accessibilityRole="button" accessibilityLabel="Cerrar menú" hitSlop={8} onPress={() => setOpen(false)}>
                <AppIcon name="close" color={colors.muted} />
              </Pressable>
            </View>
            <RecordOption title="Registrar gasto" subtitle="Alimentación, transporte, servicios" icon="arrow-top-right" color={colors.expense} background={colors.expenseContainer} onPress={() => goForm('Expense')} />
            <RecordOption title="Registrar ingreso" subtitle="Sueldo, bonificaciones, extras" icon="arrow-bottom-left" color={colors.income} background={colors.incomeContainer} onPress={() => goForm('Income')} />
            <RecordOption title="Registrar sueldo con AFP" subtitle="Calcula descuentos y sueldo neto" icon="cash" color={colors.primaryText} background={colors.primaryContainer} onPress={() => goForm('Salary')} />
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}

function Tab({ tab, active, onPress }: { tab: TabRoute; active: boolean; onPress: () => void }) {
  const tint = active ? colors.primary : colors.subtle;
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress} style={styles.tab}>
      <AppIcon name={active ? tab.activeIcon : tab.icon} color={tint} size={22} />
      <AppText variant="labelSm" numberOfLines={1} style={{ color: tint }}>{tab.label}</AppText>
    </Pressable>
  );
}

function RecordOption({ title, subtitle, icon, color, background, onPress }: { title: string; subtitle: string; icon: string; color: string; background: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.recordOption, pressed && styles.recordPressed]}>
      <View style={[styles.recordIcon, { backgroundColor: background }]}>
        <AppIcon name={icon} color={color} size={20} />
      </View>
      <View style={styles.recordText}>
        <AppText variant="label">{title}</AppText>
        <AppText variant="small" muted>{subtitle}</AppText>
      </View>
      <AppIcon name="chevron-right" color={colors.subtle} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { alignItems: 'center', backgroundColor: colors.background, borderTopColor: colors.outlineVariant, borderTopWidth: 1, flexDirection: 'row', minHeight: 64, overflow: 'visible', paddingHorizontal: 8 },
  tab: { alignItems: 'center', flex: 1, gap: 4, justifyContent: 'center', minHeight: 56 },
  registerSlot: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  register: { alignItems: 'center', backgroundColor: colors.primary, borderRadius: 99, height: 56, justifyContent: 'center', marginTop: -20, width: 56 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.95 }] },
  modalSafe: { flex: 1, justifyContent: 'flex-end' },
  scrim: { backgroundColor: colors.scrim, ...StyleSheet.absoluteFill },
  sheet: { backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderTopLeftRadius: radii.xxl, borderTopRightRadius: radii.xxl, borderTopWidth: 1, gap: 8, padding: 20 },
  sheetHeading: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  recordOption: { alignItems: 'center', backgroundColor: colors.background, borderColor: colors.outlineVariant, borderRadius: radii.lg, borderWidth: 1, flexDirection: 'row', gap: 12, padding: 16 },
  recordPressed: { borderColor: colors.primary },
  recordIcon: { alignItems: 'center', borderRadius: 99, height: 40, justifyContent: 'center', width: 40 },
  recordText: { flex: 1 },
});
