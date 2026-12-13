import {
  useFocusEffect,
  useRoute,
  type RouteProp,
} from "@react-navigation/native";
import { useCallback, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import { ActionButton } from "../components/ActionButton";
import { AppText } from "../components/AppText";
import { ChoiceChip } from "../components/ChoiceChip";
import { DateField } from "../components/DateField";
import { FormField } from "../components/FormField";
import { InfoBanner } from "../components/InfoBanner";
import { PageHeader } from "../components/PageHeader";
import { ScreenLayout } from "../components/ScreenLayout";
import { SegmentedControl } from "../components/SegmentedControl";
import { SurfaceCard } from "../components/SurfaceCard";
import { useFinanceData } from "../hooks/useFinanceData";
import { useAppNavigation } from "../navigation/useAppNavigation";
import { calculateSalary, readSalary, saveSalary } from "../services/salary";
import { colors, radii } from "../theme";
import type { SalaryDiscountInput } from "../types/finance";
import type { RootStackParamList } from "../types/navigation";
import { todayLocal } from "../utils/dates";
import {
  amountToInput,
  basisPointsToInput,
  currencySymbol,
  formatCents,
} from "../utils/money";
import { newId } from "../utils/uuid";

type Draft = SalaryDiscountInput & { key: string };
const afpOptions = [
  "AFP Integra",
  "Prima AFP",
  "Profuturo AFP",
  "AFP Habitat",
  "ONP (Sistema Nacional)",
];
const discountExamples = [
  "Aporte obligatorio AFP",
  "Prima de seguro",
  "Comisión AFP",
  "Otros descuentos",
];

export function SalaryScreen() {
  const route = useRoute<RouteProp<RootStackParamList, "Salary">>();
  const movementId = route.params?.movementId;
  const navigation = useAppNavigation();
  const { currency, notifyChanged } = useFinanceData();
  const [gross, setGross] = useState("");
  const [afp, setAfp] = useState("AFP Integra");
  const [date, setDate] = useState(todayLocal);
  const [description, setDescription] = useState("");
  const [discounts, setDiscounts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(Boolean(movementId));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!movementId) return undefined;
      let active = true;
      setLoading(true);
      readSalary(movementId)
        .then((detail) => {
          if (!active) return;
          if (!detail) throw new Error("El sueldo ya no está disponible.");
          setGross(amountToInput(detail.grossCents));
          setAfp(detail.afp ?? "");
          setDate(detail.movement.date);
          setDescription(detail.movement.description ?? "");
          setDiscounts(
            detail.discounts.map((item) => ({
              id: item.id,
              key: item.id,
              concept: item.concept,
              kind: item.kind,
              value:
                item.kind === "fijo"
                  ? amountToInput(item.value)
                  : basisPointsToInput(item.value),
            })),
          );
          setLoading(false);
          setError(null);
        })
        .catch((cause) => {
          if (active) {
            setError(
              cause instanceof Error
                ? cause.message
                : "No se pudo cargar el sueldo.",
            );
            setLoading(false);
          }
        });
      return () => {
        active = false;
      };
    }, [movementId]),
  );

  const updateDiscount = (key: string, patch: Partial<Draft>) => {
    setDiscounts((items) =>
      items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  };
  const input = { gross, afp, date, description, discounts };
  let calculation: ReturnType<typeof calculateSalary> | null = null;
  let calculationError: string | null = null;
  if (gross.trim()) {
    try {
      calculation = calculateSalary(input);
    } catch (cause) {
      calculationError =
        cause instanceof Error ? cause.message : "Revisa los importes.";
    }
  }

  const submit = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await saveSalary(input, movementId);
      notifyChanged();
      navigation.goBack();
    } catch (cause) {
      Alert.alert(
        "No se pudo guardar el sueldo",
        cause instanceof Error ? cause.message : "Inténtalo nuevamente.",
      );
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return (
    <ScreenLayout>
      <PageHeader
        title={movementId ? "Editar sueldo" : "Registro del sueldo"}
        back
      />
      {loading ? <AppText muted>Cargando sueldo…</AppText> : null}
      {error ? <InfoBanner tone="expense" text={error} /> : null}
      {!loading && !error ? (
        <View style={styles.content}>
          <FormField
            variant="amount"
            accent={colors.primaryText}
            label={`Sueldo bruto mensual (${currency})`}
            prefix={currencySymbol(currency)}
            value={gross}
            onChangeText={setGross}
            keyboardType="decimal-pad"
            placeholder="0.00"
          />

          <View style={styles.inputs}>
            <DateField
              label="Fecha de recepción"
              value={date}
              onChange={setDate}
            />
            <FormField
              label="Descripción (opcional)"
              value={description}
              onChangeText={setDescription}
              placeholder="Ej. Planilla mensual"
            />
          </View>

          <SurfaceCard style={styles.group}>
            <AppText variant="title">Régimen de pensión / AFP</AppText>
            <View style={styles.chips}>
              {afpOptions.map((option) => (
                <ChoiceChip
                  key={option}
                  label={option}
                  selected={afp === option}
                  onPress={() => setAfp(option)}
                />
              ))}
            </View>
            <FormField
              label="Nombre de AFP o régimen (editable)"
              value={afp}
              onChangeText={setAfp}
            />
          </SurfaceCard>

          <SurfaceCard style={styles.group}>
            <View style={styles.row}>
              <AppText variant="title">Descuentos configurables</AppText>
              <AppText variant="labelMd" style={{ color: colors.primaryText }}>
                % / {currencySymbol(currency)}
              </AppText>
            </View>
            <AppText variant="small" muted>
              Ingresa los valores de tu boleta. Los porcentajes se calculan
              sobre el bruto.
            </AppText>
            <View style={styles.chips}>
              {discountExamples.map((concept) => (
                <ChoiceChip
                  key={concept}
                  label={`+ ${concept}`}
                  onPress={() =>
                    setDiscounts((items) => [
                      ...items,
                      { key: newId(), concept, kind: "porcentaje", value: "" },
                    ])
                  }
                />
              ))}
            </View>
            {discounts.map((item, index) => (
              <View key={item.key} style={styles.discount}>
                <View style={styles.row}>
                  <AppText variant="label">Descuento {index + 1}</AppText>
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() =>
                      setDiscounts((items) =>
                        items.filter((value) => value.key !== item.key),
                      )
                    }
                  >
                    <AppText variant="labelMd" style={{ color: colors.expense }}>
                      Retirar
                    </AppText>
                  </Pressable>
                </View>
                <FormField
                  label="Concepto"
                  value={item.concept}
                  onChangeText={(value) =>
                    updateDiscount(item.key, { concept: value })
                  }
                  placeholder="Aporte AFP, seguro, comisión…"
                />
                <SegmentedControl
                  value={item.kind}
                  onChange={(kind) =>
                    updateDiscount(item.key, { kind, value: "" })
                  }
                  options={[
                    { value: "fijo", label: `Importe fijo (${currencySymbol(currency)})` },
                    { value: "porcentaje", label: "Porcentaje (%)" },
                  ]}
                />
                <FormField
                  label={
                    item.kind === "fijo"
                      ? `Importe (${currency})`
                      : "Porcentaje (0 a 100)"
                  }
                  prefix={item.kind === "fijo" ? currencySymbol(currency) : "%"}
                  value={item.value}
                  onChangeText={(value) => updateDiscount(item.key, { value })}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                />
                {calculation ? (
                  <AppText variant="small" muted>
                    Descuento calculado:{" "}
                    {formatCents(
                      calculation.discounts[index].amountCents,
                      currency,
                    )}
                  </AppText>
                ) : null}
              </View>
            ))}
            <ActionButton
              title="Agregar descuento"
              icon="plus"
              variant="outline"
              compact
              onPress={() =>
                setDiscounts((items) => [
                  ...items,
                  { key: newId(), concept: "", kind: "fijo", value: "" },
                ])
              }
            />
          </SurfaceCard>

          <SurfaceCard accent style={styles.summary}>
            <SummaryRow
              title="Sueldo bruto"
              amount={
                calculation
                  ? formatCents(calculation.grossCents, currency)
                  : "—"
              }
            />
            <SummaryRow
              title="Total descuentos"
              amount={
                calculation
                  ? `- ${formatCents(calculation.discountCents, currency)}`
                  : "—"
              }
              color={calculation ? colors.expense : colors.text}
            />
            <View style={styles.divider} />
            <View style={styles.row}>
              <AppText variant="title">Sueldo neto a registrar</AppText>
              <AppText variant="headline" style={{ color: colors.income }}>
                {calculation
                  ? formatCents(calculation.netCents, currency)
                  : "—"}
              </AppText>
            </View>
          </SurfaceCard>

          {calculationError ? (
            <InfoBanner tone="expense" text={calculationError} />
          ) : null}

          <ActionButton
            title={
              saving
                ? "Guardando…"
                : movementId
                  ? "Guardar cambios"
                  : "Registrar sueldo neto"
            }
            icon="check-circle-outline"
            disabled={saving}
            onPress={() => void submit()}
          />
        </View>
      ) : null}
    </ScreenLayout>
  );
}

function SummaryRow({
  title,
  amount,
  color = colors.text,
}: {
  title: string;
  amount: string;
  color?: string;
}) {
  return (
    <View style={styles.row}>
      <AppText variant="body" muted>
        {title}
      </AppText>
      <AppText variant="label" style={{ color }}>
        {amount}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: 20 },
  inputs: { gap: 12 },
  group: { gap: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  discount: {
    backgroundColor: colors.background,
    borderColor: colors.outlineVariant,
    borderRadius: radii.md,
    borderWidth: 1,
    gap: 12,
    padding: 12,
  },
  summary: { gap: 12, padding: 20 },
  row: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
  },
  divider: { backgroundColor: colors.outlineVariant, height: 1 },
});
