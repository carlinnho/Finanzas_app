import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import { ActionButton } from "../components/ActionButton";
import { AppIcon } from "../components/AppIcon";
import { AppText } from "../components/AppText";
import { ChoiceChip } from "../components/ChoiceChip";
import { DateField } from "../components/DateField";
import { FormField } from "../components/FormField";
import { InfoBanner } from "../components/InfoBanner";
import { PageHeader } from "../components/PageHeader";
import { ProgressBar } from "../components/ProgressBar";
import { ScreenLayout } from "../components/ScreenLayout";
import { SegmentedControl } from "../components/SegmentedControl";
import { SheetModal } from "../components/SheetModal";
import { SurfaceCard } from "../components/SurfaceCard";
import { useFinanceData } from "../hooks/useFinanceData";
import { calculateAutomaticGoalQuota } from "../services/financialRules";
import {
  deleteSavingsOperation,
  listSavingsEntities,
  listSavingsOperations,
  saveSavingsEntity,
  saveSavingsOperation,
  savingsProgress,
  setSavingsEntityActive,
} from "../services/savings";
import { colors, radii, swatchPalette, tintForDark } from "../theme";
import type {
  CurrencyCode,
  SavingsEntity,
  SavingsKind,
  SavingsOperation,
  SavingsOperationKind,
} from "../types/finance";
import {
  currentPeriod,
  formatDisplayDate,
  isValidDate,
  shortDate,
  shortPeriodLabel,
  todayLocal,
} from "../utils/dates";
import {
  amountToInput,
  currencySymbol,
  formatCents,
  parseAmountToCents,
  safeCents,
} from "../utils/money";

const icons = [
  "piggy-bank-outline",
  "shield-outline",
  "wallet-outline",
  "airplane",
  "home-outline",
  "star-outline",
];

type SavingsTab = "active" | "completed" | "archived";

function formatQuotaSchedule(
  quota: { plannedCents: number; monthsRemaining: number; targetPeriod: string },
  startPeriod: string,
  currency: CurrencyCode,
): string {
  const unit =
    quota.monthsRemaining === 1
      ? "presupuesto mensual"
      : "presupuestos mensuales";
  const range =
    quota.monthsRemaining === 1
      ? shortPeriodLabel(startPeriod)
      : `${shortPeriodLabel(startPeriod)} – ${shortPeriodLabel(quota.targetPeriod)}`;
  return `${quota.monthsRemaining} ${unit} (${range}) · ${formatCents(quota.plannedCents, currency)}/mes`;
}

export function SavingsScreen() {
  const { currency, revision, notifyChanged } = useFinanceData();
  const [kind, setKind] = useState<SavingsKind>("meta");
  const [tab, setTab] = useState<SavingsTab>("active");
  const [entities, setEntities] = useState<SavingsEntity[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [operations, setOperations] = useState<SavingsOperation[]>([]);
  const [entityOpen, setEntityOpen] = useState(false);
  const [editingEntity, setEditingEntity] = useState<string | null>(null);
  const [operationOpen, setOperationOpen] = useState(false);
  const [editingOperation, setEditingOperation] = useState<string | null>(null);
  const [operationType, setOperationType] =
    useState<SavingsOperationKind>("aporte");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [icon, setIcon] = useState(icons[0]);
  const [color, setColor] = useState<string>(swatchPalette[0]);
  const [target, setTarget] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [amount, setAmount] = useState("");
  const [operationDate, setOperationDate] = useState(todayLocal);
  const [operationDescription, setOperationDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError(null);
      listSavingsEntities(kind)
        .then((rows) => {
          if (active) {
            setEntities(rows);
            setLoading(false);
          }
        })
        .catch((cause) => {
          if (active) {
            setError(
              cause instanceof Error
                ? cause.message
                : "No se pudieron cargar los ahorros.",
            );
            setLoading(false);
          }
        });
      return () => {
        active = false;
      };
      // Revision and retry intentionally refresh the focused screen.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kind, revision, retry]),
  );

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    listSavingsOperations(kind, selectedId)
      .then((rows) => {
        if (active) setOperations(rows);
      })
      .catch((cause) => {
        if (active)
          Alert.alert(
            "No se pudo cargar el historial",
            cause instanceof Error ? cause.message : "Inténtalo nuevamente.",
          );
      });
    return () => {
      active = false;
    };
  }, [kind, selectedId, revision]);

  const selected = entities.find((item) => item.id === selectedId) ?? null;
  const activePeriod = currentPeriod();
  const editingTarget = editingEntity
    ? (entities.find((item) => item.id === editingEntity) ?? null)
    : null;
  let previewNote: { text: string; tone?: "primary" | "savings" } | null = null;
  if (kind === "meta") {
    const trimmedDate = targetDate.trim();
    if (!trimmedDate) {
      previewNote = {
        text: "Sin fecha objetivo, esta meta no se asignará automáticamente al presupuesto mensual.",
      };
    } else if (isValidDate(trimmedDate) && target.trim()) {
      try {
        const parsedTargetCents = parseAmountToCents(target);
        const balanceCents = editingTarget?.balanceCents ?? 0;
        const previewQuota = calculateAutomaticGoalQuota({
          targetCents: parsedTargetCents,
          balanceBeforePeriodCents: balanceCents,
          period: activePeriod,
          targetDate: trimmedDate,
        });
        if (previewQuota) {
          previewNote = {
            tone: "savings",
            text: formatQuotaSchedule(previewQuota, activePeriod, currency),
          };
        } else if (balanceCents >= parsedTargetCents) {
          previewNote = {
            tone: "savings",
            text: "La meta ya está cubierta con el saldo acumulado; no generará cuota automática.",
          };
        } else {
          previewNote = {
            text: "La fecha objetivo corresponde a un mes anterior al actual y no generará cuota automática.",
          };
        }
      } catch {
        /* Invalid amount is validated when saving. */
      }
    }
  }
  const selectedAutoQuota =
    selected &&
    selected.kind === "meta" &&
    selected.active === 1 &&
    selected.targetCents &&
    selected.targetDate
      ? calculateAutomaticGoalQuota({
          targetCents: selected.targetCents,
          balanceBeforePeriodCents: selected.balanceCents,
          period: activePeriod,
          targetDate: selected.targetDate,
        })
      : null;
  const total = entities.reduce(
    (sum, item) => safeCents(sum + item.balanceCents),
    0,
  );
  const visible = entities.filter((item) => {
    if (kind === "meta") {
      if (tab === "archived") return item.active === 0;
      if (item.active !== 1) return false;
      if (tab === "completed") {
        return item.targetCents !== null && item.balanceCents >= item.targetCents;
      }
      return item.targetCents === null || item.balanceCents < item.targetCents;
    }
    return tab === "archived" ? item.active === 0 : item.active === 1;
  });

  const changeKind = (value: SavingsKind) => {
    setKind(value);
    setTab("active");
    setSelectedId(null);
    setOperations([]);
  };
  const openCreate = () => {
    setEditingEntity(null);
    setName("");
    setDescription("");
    setIcon(icons[0]);
    setColor(swatchPalette[0]);
    setTarget("");
    setTargetDate("");
    setEntityOpen(true);
  };
  const openEdit = (item: SavingsEntity) => {
    setEditingEntity(item.id);
    setName(item.name);
    setDescription(item.description ?? "");
    setIcon(item.icon);
    setColor(item.color);
    setTarget(item.targetCents === null ? "" : amountToInput(item.targetCents));
    setTargetDate(item.targetDate ?? "");
    setEntityOpen(true);
  };
  const openOperation = (
    type: SavingsOperationKind,
    item?: SavingsOperation,
  ) => {
    setEditingOperation(item?.id ?? null);
    setOperationType(item?.type ?? type);
    setAmount(item ? amountToInput(item.amountCents) : "");
    setOperationDate(item?.date ?? todayLocal());
    setOperationDescription(item?.description ?? "");
    setOperationOpen(true);
  };
  const run = async (task: () => Promise<unknown>, close: () => void) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await task();
      close();
      notifyChanged();
    } catch (cause) {
      Alert.alert(
        "No se pudo guardar",
        cause instanceof Error ? cause.message : "Inténtalo nuevamente.",
      );
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const archive = (item: SavingsEntity) => {
    Alert.alert(
      item.active ? "Archivar ahorro" : "Reactivar ahorro",
      item.active
        ? kind === "general"
          ? "Solo se puede archivar con saldo cero. Se conservará el historial."
          : "La meta se archivará y conservará su saldo e historial."
        : "El ahorro volverá a aceptar operaciones.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: item.active ? "Archivar" : "Reactivar",
          onPress: () =>
            void run(
              () => setSavingsEntityActive(kind, item.id, item.active === 0),
              () => setSelectedId(null),
            ),
        },
      ],
    );
  };
  const removeOperation = (item: SavingsOperation) => {
    Alert.alert(
      "Eliminar operación",
      "La operación se eliminará del historial. Se comprobarán los saldos posteriores.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: () =>
            void run(
              () => deleteSavingsOperation(kind, item.id),
              () => setOperationOpen(false),
            ),
        },
      ],
    );
  };

  return (
    <>
      <ScreenLayout tab="Savings">
        <PageHeader
          title="Ahorros y metas"
          subtitle={`Total acumulado: ${formatCents(total, currency)}`}
          rightLabel={kind === "meta" ? "Nueva meta" : "Nuevo"}
          onRight={openCreate}
        />

        <View style={styles.content}>
          <SegmentedControl
            value={kind}
            onChange={changeKind}
            options={[
              { value: "meta", label: "Metas de ahorro" },
              { value: "general", label: "Ahorros generales" },
            ]}
          />

          <InfoBanner text="Los aportes reservan saldo disponible; los retiros lo devuelven. Ninguno se contabiliza como gasto o ingreso nuevo." />

          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={
              kind === "meta"
                ? [
                    { value: "active", label: "En curso" },
                    { value: "completed", label: "Completadas" },
                    { value: "archived", label: "Archivados" },
                  ]
                : [
                    { value: "active", label: "Activos" },
                    { value: "archived", label: "Archivados" },
                  ]
            }
          />

          {loading ? <AppText muted>Cargando ahorros…</AppText> : null}
          {error ? (
            <View style={styles.errorWrap}>
              <InfoBanner tone="expense" text={error} />
              <ActionButton
                title="Reintentar"
                onPress={() => setRetry((value) => value + 1)}
              />
            </View>
          ) : null}

          {!loading && !error && !visible.length ? (
            <SurfaceCard>
              <AppText muted>
                No hay {kind === "meta" ? "metas" : "ahorros"} en esta sección.
              </AppText>
            </SurfaceCard>
          ) : null}

          {!loading && !error
            ? visible.map((item) => {
                const progress = item.targetCents
                  ? savingsProgress(item.balanceCents, item.targetCents)
                  : null;
                const completed = Boolean(progress?.completed);
                const autoQuota =
                  kind === "meta" &&
                  item.active === 1 &&
                  item.targetCents &&
                  item.targetDate
                    ? calculateAutomaticGoalQuota({
                        targetCents: item.targetCents,
                        balanceBeforePeriodCents: item.balanceCents,
                        period: activePeriod,
                        targetDate: item.targetDate,
                      })
                    : null;
                return (
                  <SurfaceCard key={item.id} style={styles.goal}>
                    <View style={styles.goalHead}>
                      <View
                        style={[
                          styles.goalIcon,
                          {
                            backgroundColor: completed
                              ? colors.incomeContainer
                              : colors.savingsContainer,
                          },
                        ]}
                      >
                        <AppIcon
                          name={completed ? "check-circle-outline" : item.icon}
                          color={
                            completed
                              ? colors.income
                              : tintForDark(item.color, 0.35)
                          }
                          size={22}
                        />
                      </View>
                      <View style={styles.flex}>
                        <AppText variant="title">{item.name}</AppText>
                        <AppText variant="small" muted>
                          {item.active ? "Activo" : "Archivado"}
                          {item.targetCents
                            ? ` · Meta: ${formatCents(item.targetCents, currency)}`
                            : ""}
                        </AppText>
                        {item.targetDate ? (
                          <AppText variant="small" muted>
                            Fecha objetivo: {formatDisplayDate(item.targetDate)}
                          </AppText>
                        ) : null}
                      </View>
                      {progress ? (
                        <View
                          style={[
                            styles.percentBadge,
                            {
                              backgroundColor: completed
                                ? colors.incomeContainer
                                : colors.savingsContainer,
                            },
                          ]}
                        >
                          <AppText
                            variant="labelMd"
                            style={{
                              color: completed
                                ? colors.onIncomeContainer
                                : colors.primaryText,
                            }}
                          >
                            {Math.round(progress.percent)}%
                          </AppText>
                        </View>
                      ) : null}
                    </View>

                    {progress ? (
                      <ProgressBar
                        percent={progress.percent}
                        gradient={!completed}
                        color={colors.income}
                      />
                    ) : null}

                    <View style={styles.values}>
                      <View style={styles.valueCol}>
                        <AppText variant="small" muted>
                          Acumulado
                        </AppText>
                        <AppText
                          variant="label"
                          style={{
                            color: completed
                              ? colors.income
                              : colors.primaryText,
                          }}
                        >
                          {formatCents(item.balanceCents, currency)}
                        </AppText>
                      </View>
                      {progress ? (
                        <View style={styles.valueColRight}>
                          <AppText variant="small" muted>
                            Restante
                          </AppText>
                          <AppText variant="label">
                            {formatCents(progress.remainingCents, currency)}
                          </AppText>
                        </View>
                      ) : null}
                    </View>

                    {autoQuota ? (
                      <View style={styles.quotaBanner}>
                        <AppIcon
                          name="calendar-clock-outline"
                          color={colors.primaryText}
                          size={16}
                        />
                        <AppText
                          variant="small"
                          style={styles.quotaLabel}
                        >
                          {formatQuotaSchedule(autoQuota, activePeriod, currency)}
                        </AppText>
                      </View>
                    ) : null}

                    <View style={styles.cardFooter}>
                      <ActionButton
                        compact
                        title="Ver detalle y operaciones"
                        variant="outline"
                        onPress={() => {
                          setOperations([]);
                          setSelectedId(item.id);
                        }}
                      />
                    </View>
                  </SurfaceCard>
                );
              })
            : null}
        </View>
      </ScreenLayout>

      <SheetModal
        visible={entityOpen}
        title={
          editingEntity
            ? "Editar ahorro"
            : kind === "meta"
              ? "Crear meta de ahorro"
              : "Crear ahorro general"
        }
        onClose={() => setEntityOpen(false)}
      >
        <FormField
          label="Nombre"
          value={name}
          onChangeText={setName}
          placeholder={
            kind === "meta" ? "Ej. Viaje de fin de año" : "Ej. Fondo de emergencia"
          }
        />
        <FormField
          label="Descripción (opcional)"
          value={description}
          onChangeText={setDescription}
        />
        {kind === "meta" ? (
          <>
            <FormField
              label={`Monto objetivo (${currency})`}
              value={target}
              onChangeText={setTarget}
              keyboardType="decimal-pad"
              prefix={currencySymbol(currency)}
              placeholder="0.00"
            />
            <DateField
              label="Fecha objetivo (opcional)"
              value={targetDate}
              onChange={setTargetDate}
              optional
            />
            {previewNote ? (
              <InfoBanner tone={previewNote.tone} text={previewNote.text} />
            ) : null}
          </>
        ) : null}
        <AppText variant="labelMd" style={styles.modalLabel}>Icono</AppText>
        <View style={styles.chips}>
          {icons.map((value) => (
            <ChoiceChip
              key={value}
              variant="icon"
              label={value}
              icon={value}
              selected={icon === value}
              onPress={() => setIcon(value)}
            />
          ))}
        </View>
        <AppText variant="labelMd" style={styles.modalLabel}>Color</AppText>
        <View style={styles.swatchRow}>
          {swatchPalette.map((value) => (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityLabel={`Color ${value}`}
              onPress={() => setColor(value)}
              style={[
                styles.swatchWrap,
                color === value && styles.selectedSwatchWrap,
              ]}
            >
              <View style={[styles.swatch, { backgroundColor: value }]} />
            </Pressable>
          ))}
        </View>
        <ActionButton
          title={saving ? "Guardando…" : "Guardar"}
          disabled={saving}
          onPress={() =>
            void run(
              () =>
                saveSavingsEntity(
                  { kind, name, description, icon, color, target, targetDate },
                  editingEntity ?? undefined,
                ),
              () => setEntityOpen(false),
            )
          }
        />
      </SheetModal>

      <SheetModal
        visible={Boolean(selected) && !entityOpen && !operationOpen}
        title={selected?.name ?? "Ahorro"}
        onClose={() => setSelectedId(null)}
      >
        {selected ? (
          <>
            <View style={styles.detailSummary}>
              <AppText variant="small" style={{ color: colors.onSavingsContainer }}>
                {selected.targetCents ? "Acumulado / Meta" : "Saldo acumulado"}
              </AppText>
              <AppText variant="label">
                {formatCents(selected.balanceCents, currency)}
                {selected.targetCents
                  ? ` / ${formatCents(selected.targetCents, currency)}`
                  : ""}
              </AppText>
            </View>
            {selected.description ? (
              <AppText muted>{selected.description}</AppText>
            ) : null}
            {selected.targetDate ? (
              <View style={styles.detailMeta}>
                <AppText variant="small" muted>
                  Fecha objetivo: {formatDisplayDate(selected.targetDate)}
                </AppText>
                {selectedAutoQuota ? (
                  <AppText
                    variant="small"
                    style={{ color: colors.primaryText }}
                  >
                    {formatQuotaSchedule(selectedAutoQuota, activePeriod, currency)}
                  </AppText>
                ) : null}
              </View>
            ) : null}
            <View style={styles.actions}>
              <View style={styles.flex}>
                <ActionButton
                  compact
                  title="Editar"
                  variant="outline"
                  onPress={() => openEdit(selected)}
                />
              </View>
              <View style={styles.flex}>
                <ActionButton
                  compact
                  title={selected.active ? "Archivar" : "Reactivar"}
                  variant="outline"
                  onPress={() => archive(selected)}
                />
              </View>
            </View>
            {selected.active ? (
              <View style={styles.actions}>
                <View style={styles.flex}>
                  <ActionButton
                    compact
                    title="Retirar"
                    variant="outline"
                    onPress={() => openOperation("retiro")}
                  />
                </View>
                <View style={styles.flex}>
                  <ActionButton
                    compact
                    title="Aportar"
                    onPress={() => openOperation("aporte")}
                  />
                </View>
              </View>
            ) : null}
            <AppText variant="title">Historial de operaciones</AppText>
            {operations.length ? (
              <View style={styles.opList}>
                {operations.map((operation) => (
                  <Pressable
                    key={operation.id}
                    accessibilityRole="button"
                    onPress={() => openOperation(operation.type, operation)}
                    style={styles.operation}
                  >
                    <View style={styles.flex}>
                      <AppText variant="label">
                        {operation.type === "aporte" ? "Aporte" : "Retiro"}
                      </AppText>
                      <AppText variant="small" muted>
                        {shortDate(operation.date)} ·{" "}
                        {operation.description || "Sin descripción"}
                      </AppText>
                    </View>
                    <AppText
                      variant="label"
                      style={{
                        color:
                          operation.type === "aporte"
                            ? colors.incomeText
                            : colors.expense,
                      }}
                    >
                      {operation.type === "aporte" ? "+ " : "- "}
                      {formatCents(operation.amountCents, currency)}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            ) : (
              <AppText muted>Aún no hay operaciones.</AppText>
            )}
          </>
        ) : null}
      </SheetModal>

      <SheetModal
        visible={operationOpen}
        title={
          editingOperation
            ? "Corregir operación"
            : operationType === "aporte"
              ? "Registrar aporte"
              : "Registrar retiro"
        }
        onClose={() => setOperationOpen(false)}
      >
        <SegmentedControl
          value={operationType}
          onChange={setOperationType}
          options={[
            { value: "aporte", label: "Aporte" },
            { value: "retiro", label: "Retiro" },
          ]}
        />
        <FormField
          label={`Monto (${currency})`}
          prefix={currencySymbol(currency)}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0.00"
        />
        <DateField
          label="Fecha"
          value={operationDate}
          onChange={setOperationDate}
        />
        <FormField
          label="Descripción (opcional)"
          value={operationDescription}
          onChangeText={setOperationDescription}
        />
        <ActionButton
          title={saving ? "Guardando…" : "Guardar operación"}
          disabled={saving}
          onPress={() =>
            selected &&
            void run(
              () =>
                saveSavingsOperation(
                  {
                    kind,
                    entityId: selected.id,
                    type: operationType,
                    amount,
                    date: operationDate,
                    description: operationDescription,
                  },
                  editingOperation ?? undefined,
                ),
              () => setOperationOpen(false),
            )
          }
        />
        {editingOperation ? (
          <ActionButton
            compact
            title="Eliminar operación"
            tone="expense"
            variant="outline"
            onPress={() => {
              const item = operations.find(
                (row) => row.id === editingOperation,
              );
              if (item) removeOperation(item);
            }}
          />
        ) : null}
      </SheetModal>
    </>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  errorWrap: { gap: 12 },
  goal: { gap: 14 },
  goalHead: { alignItems: "center", flexDirection: "row", gap: 12 },
  goalIcon: {
    alignItems: "center",
    borderRadius: 99,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  percentBadge: {
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  values: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  valueCol: { gap: 2 },
  valueColRight: { alignItems: "flex-end", gap: 2 },
  quotaBanner: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderColor: colors.outlineVariant,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  quotaLabel: { color: colors.muted, flex: 1 },
  cardFooter: {
    borderTopColor: colors.outlineVariant,
    borderTopWidth: 1,
    paddingTop: 10,
  },
  detailSummary: {
    alignItems: "center",
    backgroundColor: colors.savingsContainer,
    borderRadius: radii.md,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 14,
  },
  detailMeta: { gap: 4 },
  modalLabel: { color: colors.muted },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  swatchRow: { alignItems: "center", flexDirection: "row", gap: 12 },
  swatchWrap: {
    alignItems: "center",
    borderColor: "transparent",
    borderRadius: 99,
    borderWidth: 2,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  selectedSwatchWrap: { borderColor: colors.text },
  swatch: { borderRadius: 99, height: 30, width: 30 },
  actions: { flexDirection: "row", gap: 10 },
  flex: { flex: 1, minWidth: 0 },
  opList: { gap: 8 },
  operation: {
    alignItems: "center",
    backgroundColor: colors.background,
    borderColor: colors.outlineVariant,
    borderRadius: radii.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 12,
  },
});
