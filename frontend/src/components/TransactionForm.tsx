import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useRef, useState } from "react";
import { Alert, Pressable, StyleSheet, View } from "react-native";

import { useFinanceData } from "../hooks/useFinanceData";
import { useAppNavigation } from "../navigation/useAppNavigation";
import { listCategories } from "../repositories/categories";
import { getMovement } from "../repositories/movements";
import { saveMovement } from "../services/finance";
import { colors, radii } from "../theme";
import type { Category, MovementType } from "../types/finance";
import { todayLocal } from "../utils/dates";
import { amountToInput, currencySymbol } from "../utils/money";
import { ActionButton } from "./ActionButton";
import { AppIcon } from "./AppIcon";
import { AppText } from "./AppText";
import { ChoiceChip } from "./ChoiceChip";
import { DateField } from "./DateField";
import { FormField } from "./FormField";
import { InfoBanner } from "./InfoBanner";
import { PageHeader } from "./PageHeader";
import { ScreenLayout } from "./ScreenLayout";
import { SectionHeading } from "./SectionHeading";

type Props = { kind: MovementType; movementId?: string };

export function TransactionForm({ kind, movementId }: Props) {
  const navigation = useAppNavigation();
  const { currency, revision, notifyChanged } = useFinanceData();
  const expense = kind === "gasto";
  const accent = expense ? colors.expense : colors.incomeText;
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayLocal);
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const initialized = useRef(false);
  const inFlight = useRef(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError(null);
      (async () => {
        try {
          const [allCategories, movement] = await Promise.all([
            listCategories(kind),
            movementId ? getMovement(movementId) : Promise.resolve(null),
          ]);
          if (movementId && (!movement || movement.type !== kind)) {
            throw new Error("El movimiento ya no está disponible.");
          }
          if (!active) return;
          const available = allCategories.filter(
            (item) => item.active === 1 || item.id === movement?.categoryId,
          );
          setCategories(available);
          if (!initialized.current) {
            if (movement) {
              setCategoryId(movement.categoryId);
              setAmount(amountToInput(movement.amountCents));
              setDate(movement.date);
              setDescription(movement.description ?? "");
            } else {
              setCategoryId(available[0]?.id ?? "");
            }
            initialized.current = true;
          }
          setLoading(false);
        } catch (cause) {
          if (active) {
            setError(
              cause instanceof Error
                ? cause.message
                : "No se pudieron cargar las categorías.",
            );
            setLoading(false);
          }
        }
      })();
      return () => {
        active = false;
      };
      // Refresh the category list after returning from edits or retrying a failed read.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [kind, movementId, retry, revision]),
  );

  const submit = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      await saveMovement(
        { categoryId, amount, date, description, type: kind },
        movementId,
      );
      notifyChanged();
      navigation.goBack();
    } catch (cause) {
      Alert.alert(
        "No se pudo guardar",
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
        title={
          movementId
            ? expense
              ? "Editar gasto"
              : "Editar ingreso"
            : expense
              ? "Registrar gasto"
              : "Registrar ingreso"
        }
        back
        badge={{
          label: expense ? "Egreso" : "Ingreso",
          background: expense
            ? colors.expenseContainer
            : colors.incomeContainer,
          color: expense
            ? colors.onExpenseContainer
            : colors.onIncomeContainer,
        }}
      />
      {!expense && !movementId ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate("Salary")}
          style={({ pressed }) => [styles.salaryLink, pressed && styles.pressed]}
        >
          <AppIcon
            name="calculator-variant-outline"
            color={colors.primary}
            size={20}
          />
          <AppText variant="labelMd" style={styles.salaryText}>
            ¿Registrar sueldo con descuentos AFP?
          </AppText>
          <AppIcon name="chevron-right" color={colors.primaryText} size={20} />
        </Pressable>
      ) : null}
      {loading ? <AppText muted>Cargando categorías…</AppText> : null}
      {error ? (
        <View style={styles.form}>
          <InfoBanner text={error} tone="expense" />
          <ActionButton
            title="Reintentar"
            onPress={() => setRetry((value) => value + 1)}
          />
        </View>
      ) : null}
      {!loading && !error ? (
        <View style={styles.form}>
          <FormField
            variant="amount"
            accent={accent}
            label={
              expense
                ? `Monto del gasto (${currency})`
                : `Monto del ingreso (${currency})`
            }
            prefix={currencySymbol(currency)}
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
            placeholder="0.00"
          />
          <View>
            <SectionHeading
              title={expense ? "Categoría" : "Categoría de ingreso"}
              action="+ Personalizar"
              onAction={() => navigation.navigate("Categories")}
            />
            <View style={styles.grid}>
              {categories.map((item) => (
                <ChoiceChip
                  key={item.id}
                  variant="tile"
                  label={item.name + (item.active ? "" : " (archivada)")}
                  icon={item.icon}
                  selected={categoryId === item.id}
                  onPress={() => setCategoryId(item.id)}
                />
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={() => navigation.navigate("Categories")}
                style={({ pressed }) => [
                  styles.createTile,
                  pressed && styles.pressed,
                ]}
              >
                <AppIcon
                  name="plus-circle-outline"
                  color={colors.primaryText}
                  size={24}
                />
                <AppText
                  variant="labelMd"
                  style={styles.createLabel}
                  numberOfLines={2}
                >
                  Crear nueva
                </AppText>
              </Pressable>
            </View>
          </View>
          <View style={styles.inputs}>
            <DateField
              label={expense ? "Fecha del gasto" : "Fecha"}
              value={date}
              onChange={setDate}
            />
            <FormField
              label="Descripción (opcional)"
              value={description}
              onChangeText={setDescription}
              placeholder={
                expense
                  ? "Ej. Compra semanal en el mercado"
                  : "Ej. Pago mensual de diciembre"
              }
            />
          </View>
          <View style={styles.submitWrap}>
            <ActionButton
              title={
                saving
                  ? "Guardando…"
                  : movementId
                    ? "Guardar cambios"
                    : expense
                      ? "Guardar gasto"
                      : "Guardar ingreso"
              }
              icon="check"
              disabled={saving}
              onPress={() => void submit()}
            />
          </View>
        </View>
      ) : null}
    </ScreenLayout>
  );
}

const styles = StyleSheet.create({
  salaryLink: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderRadius: radii.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginBottom: 20,
    padding: 12,
  },
  salaryText: { color: colors.text, flex: 1 },
  form: { gap: 20 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  createTile: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderRadius: radii.lg,
    borderStyle: "dashed",
    borderWidth: 1,
    flexBasis: "31%",
    flexGrow: 1,
    gap: 4,
    justifyContent: "center",
    minWidth: 96,
    padding: 12,
  },
  createLabel: { color: colors.primaryText, textAlign: "center" },
  inputs: { gap: 12 },
  submitWrap: { paddingTop: 8 },
  pressed: { opacity: 0.8 },
});
