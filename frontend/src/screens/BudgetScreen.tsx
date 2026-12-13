import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ActionButton } from '../components/ActionButton';
import { AppIcon } from '../components/AppIcon';
import { AppText } from '../components/AppText';
import { ChoiceChip } from '../components/ChoiceChip';
import { FormField } from '../components/FormField';
import { InfoBanner } from '../components/InfoBanner';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';
import { ScreenLayout } from '../components/ScreenLayout';
import { SectionHeading } from '../components/SectionHeading';
import { SegmentedControl } from '../components/SegmentedControl';
import { SheetModal } from '../components/SheetModal';
import { SurfaceCard } from '../components/SurfaceCard';
import { useFinanceData } from '../hooks/useFinanceData';
import { listCategories } from '../repositories/categories';
import { copyBudgetFromPrevious, deleteBudgetAssignment, getBudget, saveBudgetAssignment, calculatedAllocation } from '../services/budgets';
import { parseNonNegativeCents } from '../services/financialRules';
import { listSavingsEntities } from '../services/savings';
import { colors, radii } from '../theme';
import type { Budget, BudgetAssignment, BudgetTarget } from '../types/finance';
import { currentPeriod, nextPeriod, periodLabel, previousPeriod, todayLocal } from '../utils/dates';
import { amountToInput, basisPointsToInput, currencySymbol, formatCents, parsePercentToBasisPoints, safeCents } from '../utils/money';

type TargetOption = { id: string; name: string; icon: string; active: number };
const kinds: { value: BudgetTarget; label: string }[] = [
  { value: 'gasto', label: 'Gastos' }, { value: 'general', label: 'Ahorros generales' }, { value: 'meta', label: 'Metas' },
];

export function BudgetScreen() {
  const { currency, revision, notifyChanged } = useFinanceData();
  const [period, setPeriod] = useState(currentPeriod);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [targets, setTargets] = useState<Record<BudgetTarget, TargetOption[]>>({ gasto: [], general: [], meta: [] });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [target, setTarget] = useState<BudgetTarget>('gasto');
  const [targetId, setTargetId] = useState('');
  const [mode, setMode] = useState<'fijo' | 'porcentaje'>('fijo');
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true); setError(null);
    Promise.all([getBudget(period, period === currentPeriod() ? todayLocal() : undefined), listCategories('gasto'), listSavingsEntities('general'), listSavingsEntities('meta')])
      .then(([data, categories, general, goals]) => {
        if (!active) return;
        setBudget(data);
        setTargets({ gasto: categories, general, meta: goals });
        setLoading(false);
      }).catch((cause) => { if (active) { setError(cause instanceof Error ? cause.message : 'No se pudo cargar el presupuesto.'); setLoading(false); } });
    return () => { active = false; };
  // Revision and retry refresh the focused budget.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, revision, retry]));

  const changeTarget = (kind: BudgetTarget) => {
    setTarget(kind); setTargetId(targets[kind].find((item) => item.active)?.id ?? '');
  };
  const openCreate = () => {
    setEditing(null); setTarget('gasto'); setTargetId(targets.gasto.find((item) => item.active)?.id ?? '');
    setMode('fijo'); setValue(''); setOpen(true);
  };
  const openEdit = (item: BudgetAssignment) => {
    setEditing(item.id); setTarget(item.target); setTargetId(item.targetId); setMode(item.mode);
    setValue(item.mode === 'fijo' ? amountToInput(item.value) : basisPointsToInput(item.value)); setOpen(true);
  };
  const openCustomize = (item: BudgetAssignment) => {
    setEditing(null); setTarget('meta'); setTargetId(item.targetId); setMode('fijo');
    setValue(amountToInput(item.plannedCents)); setOpen(true);
  };
  const run = async (task: () => Promise<unknown>, close?: () => void) => {
    if (busy.current) return;
    busy.current = true; setSaving(true);
    try { await task(); close?.(); notifyChanged(); }
    catch (cause) { Alert.alert('No se pudo actualizar el presupuesto', cause instanceof Error ? cause.message : 'Inténtalo nuevamente.'); }
    finally { busy.current = false; setSaving(false); }
  };
  const copy = () => {
    if (period === '0001-01') return;
    const overwrite = Boolean(budget?.assignments.some((item) => !item.isAutomatic));
    const action = () => void run(() => copyBudgetFromPrevious(period, overwrite));
    if (overwrite) Alert.alert('Reemplazar asignaciones', 'Se reemplazarán las reglas de este mes con las del mes anterior. Los movimientos reales no cambiarán.',
      [{ text: 'Cancelar', style: 'cancel' }, { text: 'Reemplazar', onPress: action }]);
    else action();
  };
  const remove = (item: BudgetAssignment) => {
    Alert.alert('Eliminar asignación', `¿Eliminar la asignación de ${item.name}? No se eliminarán movimientos reales.`,
      [{ text: 'Cancelar', style: 'cancel' }, { text: 'Eliminar', style: 'destructive', onPress: () => void run(() => deleteBudgetAssignment(item.id)) }]);
  };

  const replacingAutomatic = !editing && Boolean(
    budget?.assignments.some((item) => item.isAutomatic && item.target === target && item.targetId === targetId),
  );
  let warning: string | null = null;
  if (budget && value.trim()) {
    try {
      const parsed = mode === 'fijo' ? parseNonNegativeCents(value) : parsePercentToBasisPoints(value);
      const other = budget.assignments.filter(
        (item) => item.id !== editing && !(item.isAutomatic && item.target === target && item.targetId === targetId),
      );
      const planned = other.reduce((sum, item) => safeCents(sum + item.plannedCents), calculatedAllocation(budget.incomeCents, mode, parsed));
      const basis = other.filter((item) => item.mode === 'porcentaje').reduce((sum, item) => sum + item.value, mode === 'porcentaje' ? parsed : 0);
      if (basis > 10000 || planned > budget.incomeCents) warning = 'Aviso: las asignaciones superan el 100% o los ingresos netos de este mes. Puedes guardar y ajustarlas después.';
    } catch { /* The save action displays the validation error. */ }
  }

  const spending = budget?.assignments.filter((item) => item.target === 'gasto') ?? [];
  const savingAssignments = budget?.assignments.filter((item) => item.target !== 'gasto') ?? [];
  const spendingExecuted = spending.reduce((sum, item) => safeCents(sum + item.executedCents), 0);
  const spendingPlanned = spending.reduce((sum, item) => safeCents(sum + item.plannedCents), 0);
  const savingsExecuted = savingAssignments.reduce((sum, item) => safeCents(sum + item.executedCents), 0);
  const savingsPlanned = savingAssignments.reduce((sum, item) => safeCents(sum + item.plannedCents), 0);

  const renderGroup = (items: BudgetAssignment[], title: string, executedTotal: number, plannedTotal: number, isSavings: boolean) => (
    <View style={styles.sectionBlock}>
      <SectionHeading
        title={title}
        detail={`${formatCents(executedTotal, currency)} / ${formatCents(plannedTotal, currency)}`}
        detailColor={isSavings ? colors.primaryText : colors.budgetText}
      />
      {items.length ? (
        <View style={styles.cardList}>
          {items.map((item) => {
            const remainingMonths = item.monthsRemaining ?? 1;
            const subtitle = item.isAutomatic
              ? `Automático por fecha objetivo · ${remainingMonths} ${remainingMonths === 1 ? 'mes restante' : 'meses restantes'}`
              : `${item.mode === 'fijo' ? 'Monto fijo' : `${basisPointsToInput(item.value)}%`} · ${item.target === 'general' ? 'Ahorro general' : item.target === 'meta' ? 'Meta' : 'Gasto'}`;
            const overBudget = item.remainingCents < 0;
            const completed = item.plannedCents > 0 && item.executedCents >= item.plannedCents;
            const pillBg = overBudget ? colors.expenseContainer : isSavings ? colors.savingsContainer : completed ? colors.background : colors.primaryContainer;
            const pillColor = overBudget ? colors.onExpenseContainer : isSavings ? colors.primaryText : completed ? colors.muted : colors.primaryText;
            const pillText = overBudget
              ? `Exceso ${formatCents(-item.remainingCents, currency)}`
              : isSavings && completed
                ? 'Completado'
                : `Resta ${formatCents(item.remainingCents, currency)}`;
            return (
              <SurfaceCard key={item.id} style={styles.budgetCard}>
                <View style={styles.heading}>
                  <View style={styles.category}>
                    <View style={[styles.icon, { backgroundColor: isSavings ? colors.savingsContainer : colors.budgetContainer }]}>
                      <AppIcon name={item.icon} color={isSavings ? colors.primaryText : colors.budget} size={18} />
                    </View>
                    <View style={styles.flex}>
                      <View style={styles.titleRow}>
                        <AppText variant="label" numberOfLines={1}>{item.name}</AppText>
                        {item.isAutomatic ? (
                          <View style={styles.autoBadge}>
                            <AppText variant="labelSm" style={styles.autoBadgeText}>Auto</AppText>
                          </View>
                        ) : null}
                      </View>
                      <AppText variant="small" muted>{subtitle}</AppText>
                    </View>
                  </View>
                  <View style={[styles.statusPill, { backgroundColor: pillBg }, completed && !isSavings && !overBudget && styles.statusPillBordered]}>
                    <AppText variant="labelMd" style={{ color: pillColor }}>{pillText}</AppText>
                  </View>
                </View>

                <AppText variant="small" muted>
                  {isSavings ? 'Aportado' : 'Gastado'} {formatCents(item.executedCents, currency)} de {formatCents(item.plannedCents, currency)} · {item.plannedCents ? `${Math.round(item.utilizationPercent)}%` : 'sin base'}
                </AppText>

                <ProgressBar
                  percent={item.utilizationPercent}
                  gradient={isSavings}
                  color={overBudget ? colors.expense : completed ? colors.primary : colors.budget}
                />

                <View style={styles.actions}>
                  {item.isAutomatic ? (
                    <View style={styles.flex}>
                      <ActionButton compact title="Personalizar" variant="outline" onPress={() => openCustomize(item)} />
                    </View>
                  ) : (
                    <>
                      <View style={styles.flex}>
                        <ActionButton compact title="Editar" variant="outline" onPress={() => openEdit(item)} />
                      </View>
                      <View style={styles.flex}>
                        <ActionButton compact title="Eliminar" variant="outline" tone="expense" onPress={() => remove(item)} />
                      </View>
                    </>
                  )}
                </View>
              </SurfaceCard>
            );
          })}
        </View>
      ) : (
        <SurfaceCard>
          <AppText variant="small" muted>Sin asignaciones en esta sección.</AppText>
        </SurfaceCard>
      )}
    </View>
  );

  const unassignedCents = budget ? safeCents(budget.incomeCents - budget.plannedCents) : 0;

  return <>
    <ScreenLayout tab="Budget">
      <PageHeader title="Presupuestos" subtitle={periodLabel(period)} rightLabel="Crear" onRight={openCreate} />

      <View style={styles.toolbar}>
        <View style={styles.periodNav}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mes anterior"
            disabled={period === '0001-01'}
            onPress={() => period !== '0001-01' && setPeriod(previousPeriod(period))}
            style={styles.navBtn}
          >
            <AppIcon name="chevron-left" color={period === '0001-01' ? colors.outline : colors.primaryText} />
          </Pressable>
          <AppText variant="label" style={styles.periodText}>{periodLabel(period)}</AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Mes siguiente"
            disabled={period === '9999-12'}
            onPress={() => period !== '9999-12' && setPeriod(nextPeriod(period))}
            style={styles.navBtn}
          >
            <AppIcon name="chevron-right" color={period === '9999-12' ? colors.outline : colors.primaryText} />
          </Pressable>
        </View>
        <ActionButton compact title="Copiar mes anterior" variant="outline" onPress={copy} />
      </View>

      {loading ? <AppText muted>Cargando presupuesto…</AppText> : null}
      {error ? <View style={styles.sectionBlock}><InfoBanner tone="expense" text={error} /><ActionButton title="Reintentar" onPress={() => setRetry((n) => n + 1)} /></View> : null}

      {!loading && !error && budget ? (
        <View style={styles.body}>
          <SurfaceCard style={styles.metricsCard}>
            <View style={styles.metrics}>
              <View style={[styles.metricTile, styles.metricDefault]}>
                <AppText variant="labelSm" muted numberOfLines={1}>Ingresos netos</AppText>
                <AppText variant="label" adjustsFontSizeToFit numberOfLines={1}>{formatCents(budget.incomeCents, currency)}</AppText>
              </View>
              <View style={[styles.metricTile, { backgroundColor: colors.budgetContainer }]}>
                <AppText variant="labelSm" numberOfLines={1} style={{ color: colors.onBudgetContainer }}>Asignado</AppText>
                <AppText variant="label" adjustsFontSizeToFit numberOfLines={1} style={{ color: colors.onBudgetContainer }}>{formatCents(budget.plannedCents, currency)}</AppText>
              </View>
              <View style={[styles.metricTile, { backgroundColor: colors.primaryContainer }]}>
                <AppText variant="labelSm" numberOfLines={1} style={{ color: colors.primaryText }}>Por asignar</AppText>
                <AppText variant="label" adjustsFontSizeToFit numberOfLines={1} style={{ color: unassignedCents < 0 ? colors.expense : colors.text }}>{formatCents(unassignedCents, currency)}</AppText>
              </View>
            </View>
          </SurfaceCard>

          {budget.plannedCents > budget.incomeCents || budget.percentBasisPoints > 10000 ? (
            <InfoBanner tone="expense" text="Las asignaciones superan los ingresos o el 100% de la base porcentual." />
          ) : null}

          {!budget.assignments.length ? (
            <SurfaceCard><AppText muted>Aún no hay asignaciones para este mes.</AppText></SurfaceCard>
          ) : null}

          {renderGroup(spending, 'Presupuestos de gastos', spendingExecuted, spendingPlanned, false)}
          {renderGroup(savingAssignments, 'Destinado al ahorro', savingsExecuted, savingsPlanned, true)}
        </View>
      ) : null}
    </ScreenLayout>

    <SheetModal visible={open} title={editing ? 'Editar asignación' : replacingAutomatic ? 'Personalizar asignación' : 'Nuevo presupuesto'} onClose={() => setOpen(false)}>
      {replacingAutomatic ? <InfoBanner tone="savings" text="Al guardar crearás una asignación manual solo para este mes, reemplazando la cuota automática." /> : null}
      <AppText variant="labelMd" style={styles.modalLabel}>Destino</AppText>
      <View style={styles.chips}>{kinds.map((item) => <ChoiceChip key={item.value} label={item.label} selected={target === item.value} onPress={() => changeTarget(item.value)} />)}</View>
      <AppText variant="labelMd" style={styles.modalLabel}>Categoría, ahorro o meta</AppText>
      <View style={styles.chips}>{targets[target].filter((item) => item.active || item.id === targetId).map((item) => <ChoiceChip key={item.id} label={item.name + (item.active ? '' : ' (archivado)')} selected={targetId === item.id} onPress={() => setTargetId(item.id)} />)}</View>
      {!targets[target].some((item) => item.active) ? <InfoBanner text="Crea o reactiva un destino antes de asignarle presupuesto." /> : null}
      <AppText variant="labelMd" style={styles.modalLabel}>Modalidad de asignación</AppText>
      <SegmentedControl
        value={mode}
        onChange={(next) => { setMode(next); setValue(''); }}
        options={[
          { value: 'fijo', label: `Monto fijo (${currencySymbol(currency)})` },
          { value: 'porcentaje', label: 'Porcentaje (%)' },
        ]}
      />
      <FormField label={mode === 'fijo' ? `Importe asignado (${currency})` : 'Porcentaje de ingresos netos'} prefix={mode === 'fijo' ? currencySymbol(currency) : '%'} value={value} onChangeText={setValue} keyboardType="decimal-pad" placeholder="0.00" />
      {warning ? <InfoBanner tone="expense" text={warning} /> : null}
      <ActionButton title={saving ? 'Guardando…' : 'Guardar asignación'} disabled={saving} onPress={() => void run(() => saveBudgetAssignment(period, { target, targetId, mode, value }, editing ?? undefined), () => setOpen(false))} />
    </SheetModal>
  </>;
}

const styles = StyleSheet.create({
  toolbar: { gap: 12, marginBottom: 20 },
  periodNav: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
  navBtn: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderRadius: radii.pill, borderWidth: 1, height: 36, justifyContent: 'center', width: 36 },
  periodText: { color: colors.text },
  body: { gap: 20 },
  metricsCard: { padding: 12 },
  metrics: { flexDirection: 'row', gap: 8 },
  metricTile: { alignItems: 'center', borderRadius: radii.md, flex: 1, gap: 4, minWidth: 0, paddingHorizontal: 6, paddingVertical: 10 },
  metricDefault: { backgroundColor: colors.background, borderColor: colors.outlineVariant, borderWidth: 1 },
  sectionBlock: { gap: 4 },
  cardList: { gap: 10 },
  budgetCard: { gap: 10 },
  heading: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  category: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 10, minWidth: 0 },
  titleRow: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  autoBadge: { backgroundColor: colors.savingsContainer, borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 2 },
  autoBadgeText: { color: colors.primaryText, fontSize: 11 },
  statusPill: { borderRadius: radii.pill, flexShrink: 0, paddingHorizontal: 10, paddingVertical: 4 },
  statusPillBordered: { borderColor: colors.outlineVariant, borderWidth: 1 },
  icon: { alignItems: 'center', borderRadius: 99, height: 36, justifyContent: 'center', width: 36 },
  modalLabel: { color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', gap: 8, paddingTop: 2 },
  flex: { flex: 1, minWidth: 0 },
});
