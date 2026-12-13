import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, G } from "react-native-svg";

import { ActionButton } from "../components/ActionButton";
import { AppIcon } from "../components/AppIcon";
import { AppText } from "../components/AppText";
import { InfoBanner } from "../components/InfoBanner";
import { ProgressBar } from "../components/ProgressBar";
import { ScreenLayout } from "../components/ScreenLayout";
import { SectionHeading } from "../components/SectionHeading";
import { SurfaceCard } from "../components/SurfaceCard";
import { TransactionRow } from "../components/TransactionRow";
import { useFinanceData } from "../hooks/useFinanceData";
import { useAppNavigation } from "../navigation/useAppNavigation";
import {
  getFinancialSnapshot,
  listRecentActivity,
} from "../repositories/ledger";
import { getMonthlyExpensesByCategory } from "../repositories/movements";
import { getBudget } from "../services/budgets";
import { listSavingsEntities, savingsProgress } from "../services/savings";
import { chartPalette, colors, radii, tintForDark } from "../theme";
import type {
  Budget,
  ExpenseTotal,
  FinancialActivity,
  FinancialSnapshot,
  SavingsEntity,
} from "../types/finance";
import {
  currentPeriod,
  nextPeriod,
  periodLabel,
  previousPeriod,
  shortDate,
  todayLocal,
} from "../utils/dates";
import { formatCents, safeCents } from "../utils/money";

export function DashboardScreen() {
  const navigation = useAppNavigation();
  const { currency, revision } = useFinanceData();
  const [period, setPeriod] = useState(currentPeriod);
  const [snapshot, setSnapshot] = useState<FinancialSnapshot | null>(null);
  const [budget, setBudget] = useState<Budget | null>(null);
  const [goals, setGoals] = useState<SavingsEntity[]>([]);
  const [expenses, setExpenses] = useState<ExpenseTotal[]>([]);
  const [recent, setRecent] = useState<FinancialActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError(null);
      const through = period < currentPeriod() ? `${period}-31` : todayLocal();
      Promise.all([
        getFinancialSnapshot(period),
        getBudget(period, through),
        listSavingsEntities("meta", through),
        getMonthlyExpensesByCategory(period, through),
        listRecentActivity(period, through, 3),
      ])
        .then(([summary, plan, goalRows, byCategory, movements]) => {
          if (active) {
            setSnapshot(summary);
            setBudget(plan);
            setGoals(goalRows);
            setExpenses(byCategory);
            setRecent(movements);
            setLoading(false);
          }
        })
        .catch((cause) => {
          if (active) {
            setError(
              cause instanceof Error
                ? cause.message
                : "No se pudieron cargar los indicadores.",
            );
            setLoading(false);
          }
        });
      return () => {
        active = false;
      };
      // Revision and retry deliberately re-run the focused summary query.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [period, revision, retry]),
  );

  const spendingAssignments =
    budget?.assignments.filter((item) => item.target === "gasto") ?? [];
  const savingsAssignments =
    budget?.assignments.filter((item) => item.target !== "gasto") ?? [];
  const spendingPlanned = spendingAssignments.reduce(
    (sum, item) => safeCents(sum + item.plannedCents),
    0,
  );
  const spendingExecuted = spendingAssignments.reduce(
    (sum, item) => safeCents(sum + item.executedCents),
    0,
  );
  const spendingPercent = spendingPlanned
    ? (spendingExecuted / spendingPlanned) * 100
    : 0;
  const savingsPlanned = savingsAssignments.reduce(
    (sum, item) => safeCents(sum + item.plannedCents),
    0,
  );
  const savingsExecuted = savingsAssignments.reduce(
    (sum, item) => safeCents(sum + item.executedCents),
    0,
  );
  const atMinPeriod = period === "0001-01";
  const atCurrentPeriod = period >= currentPeriod();

  return (
    <ScreenLayout tab="Dashboard" glow>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <AppText variant="small" muted>
            Mis Finanzas
          </AppText>
          <View style={styles.periodRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes anterior"
              disabled={atMinPeriod}
              hitSlop={8}
              onPress={() => setPeriod(previousPeriod(period))}
              style={styles.periodArrow}
            >
              <AppIcon
                name="chevron-left"
                color={atMinPeriod ? colors.outline : colors.primaryText}
                size={20}
              />
            </Pressable>
            <AppText variant="headlineMd" style={styles.periodTitle}>
              {periodLabel(period)}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mes siguiente"
              disabled={atCurrentPeriod}
              hitSlop={8}
              onPress={() => setPeriod(nextPeriod(period))}
              style={styles.periodArrow}
            >
              <AppIcon
                name="chevron-right"
                color={atCurrentPeriod ? colors.outline : colors.primaryText}
                size={20}
              />
            </Pressable>
          </View>
        </View>
        <Pressable
          accessibilityLabel="Abrir configuración"
          accessibilityRole="button"
          onPress={() => navigation.navigate("Settings")}
          style={({ pressed }) => [styles.settings, pressed && styles.pressed]}
        >
          <AppIcon name="cog-outline" color={colors.text} size={20} />
        </Pressable>
      </View>

      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.heroBalance}>
            <AppText variant="labelMd" style={styles.heroLabel}>
              Saldo disponible del mes
            </AppText>
            <AppText
              variant="display"
              adjustsFontSizeToFit
              numberOfLines={1}
              style={styles.heroValue}
            >
              {!loading && !error && snapshot
                ? formatCents(snapshot.availableCents, currency)
                : "—"}
            </AppText>
          </View>
          <View style={styles.currencyBadge}>
            <AppText variant="labelMd" style={styles.currencyText}>
              {currency}
            </AppText>
          </View>
        </View>

        <View style={styles.heroStats}>
          <View style={styles.heroStatCol}>
            <AppText variant="small" muted>
              Saldo anterior
            </AppText>
            <AppText variant="label" style={styles.heroStatValue}>
              {!loading && !error && snapshot
                ? formatCents(snapshot.previousAvailableCents, currency)
                : "—"}
            </AppText>
          </View>
          <View style={styles.heroStatCol}>
            <AppText variant="small" muted>
              Sobrante del mes
            </AppText>
            <AppText
              variant="label"
              style={{
                color:
                  snapshot && snapshot.monthSurplusCents < 0
                    ? colors.expense
                    : colors.primaryText,
              }}
            >
              {!loading && !error && snapshot
                ? formatCents(snapshot.monthSurplusCents, currency)
                : "—"}
            </AppText>
          </View>
        </View>
      </View>

      {loading ? <AppText muted>Cargando movimientos…</AppText> : null}
      {error ? (
        <View style={styles.error}>
          <InfoBanner text={error} tone="expense" />
          <ActionButton
            title="Reintentar"
            onPress={() => setRetry((value) => value + 1)}
          />
        </View>
      ) : null}

      {!loading && !error && snapshot && budget ? (
        <View style={styles.sections}>
          <View style={styles.twoCol}>
            <Metric
              title="Ingresos"
              amount={formatCents(snapshot.incomeCents, currency)}
              icon="arrow-bottom-left"
              tone="income"
            />
            <Metric
              title="Gastos"
              amount={formatCents(snapshot.expenseCents, currency)}
              icon="arrow-top-right"
              tone="expense"
            />
          </View>

          <View style={styles.twoCol}>
            <View style={styles.col}>
              <ActionButton
                title="Ingreso"
                icon="plus-circle-outline"
                iconColor={colors.income}
                variant="outline"
                compact
                onPress={() => navigation.navigate("Income")}
              />
            </View>
            <View style={styles.col}>
              <ActionButton
                title="Gasto"
                icon="minus-circle-outline"
                iconColor={colors.expense}
                variant="outline"
                compact
                onPress={() => navigation.navigate("Expense")}
              />
            </View>
          </View>

          <SurfaceCard style={styles.card}>
            <SectionHeading
              title="Gastos por categoría"
              detail={`Total ${formatCents(snapshot.expenseCents, currency)}`}
              detailColor={colors.muted}
            />
            {expenses.length ? (
              <View style={styles.chartRow}>
                <Donut rows={expenses} total={snapshot.expenseCents} />
                <View style={styles.legend}>
                  {expenses.map((item, index) => (
                    <Legend
                      key={item.categoryId}
                      color={resolveSegmentColor(item.color, index)}
                      label={item.categoryName}
                      amount={formatCents(item.amountCents, currency)}
                    />
                  ))}
                </View>
              </View>
            ) : (
              <AppText variant="small" muted>
                Aún no hay gastos en este mes.
              </AppText>
            )}
          </SurfaceCard>

          <SurfaceCard style={styles.card}>
            <SectionHeading
              title="Presupuesto mensual"
              action="Ver detalle"
              onAction={() => navigation.navigate("Budget")}
            />
            <View style={styles.budgetBlock}>
              <View style={styles.rowBetween}>
                <AppText variant="small" style={styles.mutedCopy}>
                  Gastos: {formatCents(spendingExecuted, currency)} de{" "}
                  {formatCents(spendingPlanned, currency)}
                </AppText>
                <AppText
                  variant="labelMd"
                  style={{
                    color:
                      spendingPercent > 100
                        ? colors.expense
                        : colors.budgetText,
                  }}
                >
                  {spendingPlanned ? `${Math.round(spendingPercent)}%` : "—"}
                </AppText>
              </View>
              <ProgressBar
                percent={spendingPercent}
                color={spendingPercent > 100 ? colors.expense : colors.budget}
                height={8}
              />
            </View>
            <View style={styles.budgetFooter}>
              <View style={styles.rowBetween}>
                <AppText variant="small" style={styles.mutedCopy}>
                  Destinado al ahorro
                </AppText>
                <AppText variant="labelMd" style={{ color: colors.primaryText }}>
                  {formatCents(savingsExecuted, currency)} /{" "}
                  {formatCents(savingsPlanned, currency)}
                </AppText>
              </View>
              <View style={styles.rowBetween}>
                <AppText variant="small" muted>
                  Por asignar del mes
                </AppText>
                <AppText variant="small" muted>
                  {formatCents(
                    safeCents(budget.incomeCents - budget.plannedCents),
                    currency,
                  )}
                </AppText>
              </View>
            </View>
          </SurfaceCard>

          <SurfaceCard style={styles.card}>
            <SectionHeading
              title="Metas de ahorro"
              action="Ver metas"
              onAction={() => navigation.navigate("Savings")}
            />
            <View style={styles.rowBetween}>
              <AppText variant="small" muted>
                Ahorro acumulado total
              </AppText>
              <AppText variant="labelMd" style={{ color: colors.primaryText }}>
                {formatCents(snapshot.totalSavingsCents, currency)}
              </AppText>
            </View>
            <AppText variant="small" muted>
              Generales {formatCents(snapshot.generalSavingsCents, currency)} ·
              En metas {formatCents(snapshot.goalSavingsCents, currency)}
            </AppText>
            {goals
              .filter((item) => item.active === 1 && item.targetCents)
              .slice(0, 2)
              .map((goal) => {
                const progress = savingsProgress(
                  goal.balanceCents,
                  goal.targetCents!,
                );
                return (
                  <View key={goal.id} style={styles.goalProgress}>
                    <View style={styles.rowBetween}>
                      <AppText variant="label" numberOfLines={1} style={styles.flex}>
                        {goal.name}
                      </AppText>
                      <AppText
                        variant="labelMd"
                        style={{ color: colors.primaryText }}
                      >
                        {formatCents(goal.balanceCents, currency)} /{" "}
                        {formatCents(goal.targetCents!, currency)}
                      </AppText>
                    </View>
                    <ProgressBar percent={progress.percent} gradient height={8} />
                  </View>
                );
              })}
          </SurfaceCard>

          <View style={styles.recentSection}>
            <SectionHeading
              title="Movimientos recientes"
              action="Ver todo"
              onAction={() => navigation.navigate("History")}
            />
            {recent.length ? (
              <View style={styles.recentList}>
                {recent.map((item) => {
                  const contribution = item.direction === "aporte";
                  const out = item.bucket === "gasto" || contribution;
                  const title = item.direction
                    ? `${contribution ? "Aporte" : "Retiro"} · ${item.title}`
                    : item.title;
                  return (
                    <TransactionRow
                      key={item.id}
                      title={title}
                      detail={
                        shortDate(item.date) +
                        " · " +
                        (item.description || "Sin descripción")
                      }
                      amount={
                        (out ? "- " : "+ ") +
                        formatCents(item.amountCents, currency)
                      }
                      icon={item.icon}
                      kind={out ? "expense" : "income"}
                      onPress={() =>
                        navigation.navigate(
                          item.direction ? "Savings" : "History",
                        )
                      }
                    />
                  );
                })}
              </View>
            ) : (
              <SurfaceCard>
                <AppText variant="small" muted>
                  Aún no hay movimientos registrados.
                </AppText>
              </SurfaceCard>
            )}
          </View>
        </View>
      ) : null}
    </ScreenLayout>
  );
}

function resolveSegmentColor(color: string, index: number): string {
  return color ? tintForDark(color, 0.32) : chartPalette[index % chartPalette.length];
}

function Metric({
  title,
  amount,
  icon,
  tone,
}: {
  title: string;
  amount: string;
  icon: string;
  tone: "income" | "expense";
}) {
  const color = tone === "income" ? colors.income : colors.expense;
  return (
    <SurfaceCard style={styles.metricCard}>
      <View style={styles.metricTop}>
        <AppText variant="small" style={styles.mutedCopy}>
          {title}
        </AppText>
        <View
          style={[
            styles.metricIcon,
            {
              backgroundColor:
                tone === "income"
                  ? colors.incomeContainer
                  : colors.expenseContainer,
            },
          ]}
        >
          <AppIcon name={icon} color={color} size={18} />
        </View>
      </View>
      <AppText
        variant="headlineMd"
        adjustsFontSizeToFit
        numberOfLines={1}
        style={{ color }}
      >
        {amount}
      </AppText>
    </SurfaceCard>
  );
}

function Donut({ rows, total }: { rows: ExpenseTotal[]; total: number }) {
  const segments = rows.map((item, index) => {
    const length = total ? (item.amountCents / total) * 264 : 0;
    const offset = total
      ? (rows.slice(0, index).reduce((sum, row) => sum + row.amountCents, 0) /
          total) *
        264
      : 0;
    return (
      <Circle
        key={item.categoryId}
        cx="56"
        cy="56"
        r="42"
        fill="none"
        stroke={resolveSegmentColor(item.color, index)}
        strokeWidth="12"
        strokeDasharray={`${length} 264`}
        strokeDashoffset={-offset}
      />
    );
  });
  return (
    <View style={styles.donutWrap}>
      <Svg width={112} height={112} viewBox="0 0 112 112">
        <G rotation="-90" origin="56, 56">
          <Circle
            cx="56"
            cy="56"
            r="42"
            fill="none"
            stroke={colors.outlineVariant}
            strokeWidth="12"
          />
          {segments}
        </G>
      </Svg>
      <AppText variant="labelMd" style={styles.donutLabel}>
        {rows.length} {rows.length === 1 ? "rubro" : "rubros"}
      </AppText>
    </View>
  );
}

function Legend({
  color,
  label,
  amount,
}: {
  color: string;
  label: string;
  amount: string;
}) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="small" numberOfLines={1} style={styles.legendLabel}>
        {label}
      </AppText>
      <AppText variant="labelMd">{amount}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    marginBottom: 16,
  },
  headerCopy: { flex: 1, gap: 4 },
  periodRow: { alignItems: "center", flexDirection: "row", gap: 6 },
  periodArrow: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: radii.pill,
    borderWidth: 1,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  periodTitle: { color: colors.text },
  settings: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: radii.pill,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  hero: {
    gap: 16,
    marginBottom: 20,
    paddingBottom: 4,
    paddingTop: 4,
  },
  heroTop: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
  },
  heroBalance: { flex: 1, gap: 4 },
  heroLabel: { color: colors.muted },
  heroValue: { color: colors.text },
  currencyBadge: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderRadius: radii.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  currencyText: { color: colors.text },
  heroStats: {
    borderTopColor: colors.outlineVariant,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 12,
    paddingTop: 12,
  },
  heroStatCol: { flex: 1, gap: 2 },
  heroStatValue: { color: colors.text },
  error: { gap: 12, marginBottom: 16 },
  sections: { gap: 20 },
  twoCol: { flexDirection: "row", gap: 12 },
  col: { flex: 1, minWidth: 0 },
  metricCard: { flex: 1, gap: 8, justifyContent: "space-between", minWidth: 0 },
  metricTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  metricIcon: {
    alignItems: "center",
    borderRadius: 99,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  card: { gap: 12 },
  mutedCopy: { color: colors.muted },
  chartRow: { alignItems: "center", flexDirection: "row", gap: 16 },
  donutWrap: { height: 112, justifyContent: "center", width: 112 },
  donutLabel: {
    color: colors.text,
    position: "absolute",
    textAlign: "center",
    width: 112,
  },
  legend: { flex: 1, gap: 8 },
  legendItem: { alignItems: "center", flexDirection: "row", gap: 6 },
  legendLabel: { color: colors.muted, flex: 1 },
  dot: { borderRadius: 99, height: 10, width: 10 },
  budgetBlock: { gap: 6 },
  budgetFooter: {
    borderTopColor: colors.outlineVariant,
    borderTopWidth: 1,
    gap: 6,
    paddingTop: 10,
  },
  rowBetween: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    justifyContent: "space-between",
  },
  goalProgress: { gap: 6, marginTop: 4 },
  flex: { flex: 1 },
  recentSection: { gap: 0 },
  recentList: { gap: 8 },
  pressed: { opacity: 0.8 },
});
