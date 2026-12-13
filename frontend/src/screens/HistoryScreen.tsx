import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';
import { Alert, StyleSheet, TextInput, View } from 'react-native';

import { ActionButton } from '../components/ActionButton';
import { AppIcon } from '../components/AppIcon';
import { AppText } from '../components/AppText';
import { ChoiceChip } from '../components/ChoiceChip';
import { PageHeader } from '../components/PageHeader';
import { PeriodField } from '../components/PeriodField';
import { ScreenLayout } from '../components/ScreenLayout';
import { SheetModal } from '../components/SheetModal';
import { SurfaceCard } from '../components/SurfaceCard';
import { TransactionRow } from '../components/TransactionRow';
import { useFinanceData } from '../hooks/useFinanceData';
import { useAppNavigation } from '../navigation/useAppNavigation';
import { listCategories } from '../repositories/categories';
import { deleteMovement, listMovements } from '../repositories/movements';
import { colors, fonts, radii } from '../theme';
import type { Category, Movement, MovementType } from '../types/finance';
import { currentPeriod, formatDisplayDate, isValidPeriod, periodLabel, shortDate } from '../utils/dates';
import { formatCents } from '../utils/money';

type TypeFilter = MovementType | 'todos';

export function HistoryScreen() {
  const navigation = useAppNavigation();
  const { currency, revision, notifyChanged } = useFinanceData();
  const [type, setType] = useState<TypeFilter>('todos');
  const [categoryId, setCategoryId] = useState('');
  const [period, setPeriod] = useState(currentPeriod);
  const [allPeriods, setAllPeriods] = useState(false);
  const [query, setQuery] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [selected, setSelected] = useState<Movement | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const deleting = useRef(false);
  const validPeriod = allPeriods || (isValidPeriod(period) && period !== '9999-12');

  useFocusEffect(useCallback(() => {
    let active = true;
    if (!validPeriod) { setLoading(false); return () => { active = false; }; }
    setLoading(true);
    setError(null);
    Promise.all([
      listCategories(),
      listMovements({ type: type === 'todos' ? undefined : type, categoryId: categoryId || undefined, period: allPeriods ? undefined : period, search: query }),
    ]).then(([items, rows]) => {
      if (active) { setCategories(items); setMovements(rows); setLoading(false); }
    }).catch((cause) => {
      if (active) { setError(cause instanceof Error ? cause.message : 'No se pudo cargar el historial.'); setLoading(false); }
    });
    return () => { active = false; };
  // Revision and retry deliberately re-run the focused history query.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, categoryId, period, allPeriods, query, revision, retry, validPeriod]));

  const remove = async () => {
    if (!selected || deleting.current) return;
    deleting.current = true;
    try {
      await deleteMovement(selected.id);
      setDeleteConfirm(false);
      setSelected(null);
      notifyChanged();
    } catch (cause) {
      Alert.alert('No se pudo eliminar', cause instanceof Error ? cause.message : 'Inténtalo nuevamente.');
    } finally {
      deleting.current = false;
    }
  };

  const changeType = (value: TypeFilter) => { setType(value); setCategoryId(''); };
  const availableCategories = categories.filter((item) => type === 'todos' || item.type === type);
  const subtitle = allPeriods
    ? 'Todos los movimientos'
    : isValidPeriod(period)
      ? `Movimientos de ${periodLabel(period)}`
      : 'Selecciona un periodo válido';

  return (
    <>
      <ScreenLayout tab="History">
        <PageHeader title="Historial" subtitle={subtitle} />

        <View style={styles.content}>
          <View style={styles.search}>
            <AppIcon name="magnify" color={colors.subtle} size={20} />
            <TextInput
              accessibilityLabel="Buscar movimientos"
              placeholder="Buscar por descripción o categoría"
              placeholderTextColor={colors.subtle}
              selectionColor={colors.primary}
              style={styles.searchInput}
              value={query}
              onChangeText={setQuery}
            />
          </View>

          <View style={styles.filters}>
            <ChoiceChip label="Todos" selected={type === 'todos'} onPress={() => changeType('todos')} />
            <ChoiceChip label="Ingresos" selected={type === 'ingreso'} onPress={() => changeType('ingreso')} />
            <ChoiceChip label="Gastos" selected={type === 'gasto'} onPress={() => changeType('gasto')} />
          </View>

          <View style={styles.filters}>
            <ChoiceChip label="Todos los meses" selected={allPeriods} onPress={() => setAllPeriods(true)} />
            <ChoiceChip label="Por mes" icon="calendar-month-outline" selected={!allPeriods} onPress={() => setAllPeriods(false)} />
          </View>

          {!allPeriods ? <PeriodField label="Periodo" value={period} onChange={setPeriod} /> : null}
          {!validPeriod ? <AppText variant="small" style={styles.validation}>Selecciona un periodo válido.</AppText> : null}

          <View style={styles.categoryBlock}>
            <AppText variant="labelMd" style={styles.categoryTitle}>Categoría</AppText>
            <View style={styles.filters}>
              <ChoiceChip label="Todas" selected={!categoryId} onPress={() => setCategoryId('')} />
              {availableCategories.map((item) => (
                <ChoiceChip
                  key={item.id}
                  label={item.name + (item.active ? '' : ' (archivada)')}
                  selected={categoryId === item.id}
                  onPress={() => setCategoryId(item.id)}
                />
              ))}
            </View>
          </View>

          {loading ? <AppText muted>Cargando movimientos…</AppText> : null}
          {error ? (
            <View style={styles.error}>
              <AppText style={styles.validation}>{error}</AppText>
              <ActionButton title="Reintentar" onPress={() => setRetry((value) => value + 1)} />
            </View>
          ) : null}

          {!loading && !error && validPeriod ? (
            movements.length ? (
              <View style={styles.list}>
                {movements.map((item) => (
                  <TransactionRow
                    key={item.id}
                    title={item.categoryName}
                    detail={shortDate(item.date) + ' · ' + (item.description || 'Sin descripción')}
                    amount={(item.type === 'gasto' ? '- ' : '+ ') + formatCents(item.amountCents, currency)}
                    icon={item.categoryIcon}
                    kind={item.type === 'gasto' ? 'expense' : 'income'}
                    onPress={() => setSelected(item)}
                  />
                ))}
              </View>
            ) : (
              <SurfaceCard style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <AppIcon name="receipt-text-outline" color={colors.subtle} size={28} />
                </View>
                <AppText variant="title">Sin movimientos registrados</AppText>
                <AppText variant="small" muted style={styles.emptyText}>
                  No encontramos ingresos ni gastos para estos filtros. Registra un movimiento con el botón central.
                </AppText>
              </SurfaceCard>
            )
          ) : null}
        </View>
      </ScreenLayout>

      <SheetModal visible={Boolean(selected) && !deleteConfirm} title="Detalle del movimiento" onClose={() => setSelected(null)}>
        {selected ? (
          <>
            <View style={[styles.detailHead, { backgroundColor: selected.type === 'ingreso' ? colors.incomeContainer : colors.expenseContainer }]}>
              <AppText variant="label" style={styles.flex}>{selected.categoryName}</AppText>
              <AppText variant="headlineMd" style={{ color: selected.type === 'ingreso' ? colors.onIncomeContainer : colors.onExpenseContainer }}>
                {(selected.type === 'gasto' ? '- ' : '+ ') + formatCents(selected.amountCents, currency)}
              </AppText>
            </View>
            <View style={styles.detailRow}>
              <AppText variant="body" muted>Fecha</AppText>
              <AppText variant="body">{formatDisplayDate(selected.date)}</AppText>
            </View>
            <View style={styles.detailRow}>
              <AppText variant="body" muted>Descripción</AppText>
              <AppText variant="body" style={styles.detailValue}>{selected.description || 'Sin descripción'}</AppText>
            </View>
            <View style={styles.actions}>
              <View style={styles.flex}>
                <ActionButton
                  compact
                  title="Editar"
                  icon="pencil-outline"
                  variant="outline"
                  onPress={() => {
                    const screen = selected.hasSalaryDetails ? 'Salary' : selected.type === 'ingreso' ? 'Income' : 'Expense';
                    const id = selected.id;
                    setSelected(null);
                    navigation.navigate(screen, { movementId: id });
                  }}
                />
              </View>
              <View style={styles.flex}>
                <ActionButton compact title="Eliminar" icon="delete-outline" tone="expense" onPress={() => setDeleteConfirm(true)} />
              </View>
            </View>
          </>
        ) : null}
      </SheetModal>

      <SheetModal visible={deleteConfirm} title="¿Eliminar este movimiento?" onClose={() => setDeleteConfirm(false)}>
        <AppText muted>Se eliminará permanentemente de tu historial local y se recalculará tu saldo disponible.</AppText>
        <View style={styles.actions}>
          <View style={styles.flex}><ActionButton compact title="Cancelar" variant="outline" onPress={() => setDeleteConfirm(false)} /></View>
          <View style={styles.flex}><ActionButton compact title="Eliminar" tone="expense" onPress={() => void remove()} /></View>
        </View>
      </SheetModal>
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  search: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderRadius: radii.input, borderWidth: 1, flexDirection: 'row', gap: 10, paddingHorizontal: 14 },
  searchInput: { color: colors.text, flex: 1, fontFamily: fonts.regular, fontSize: 14, minHeight: 48 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  categoryBlock: { gap: 8 },
  categoryTitle: { color: colors.muted },
  validation: { color: colors.expense },
  error: { gap: 12 },
  list: { gap: 8 },
  empty: { alignItems: 'center', gap: 10, padding: 28 },
  emptyIcon: { alignItems: 'center', backgroundColor: colors.background, borderColor: colors.outlineVariant, borderRadius: 99, borderWidth: 1, height: 56, justifyContent: 'center', width: 56 },
  emptyText: { textAlign: 'center' },
  detailHead: { alignItems: 'center', borderRadius: radii.md, flexDirection: 'row', gap: 12, justifyContent: 'space-between', padding: 16 },
  detailRow: { flexDirection: 'row', gap: 16, justifyContent: 'space-between' },
  detailValue: { flex: 1, textAlign: 'right' },
  actions: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
});
