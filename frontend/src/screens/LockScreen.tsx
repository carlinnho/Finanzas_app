import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ActionButton } from "../components/ActionButton";
import { AppIcon } from "../components/AppIcon";
import { AppText } from "../components/AppText";
import { AtmosphericGlow } from "../components/AtmosphericGlow";
import { InfoBanner } from "../components/InfoBanner";
import { SurfaceCard } from "../components/SurfaceCard";
import { colors, radii } from "../theme";
import type { AuthenticationStatus } from "../types/authentication";

type Props = {
  status: Exclude<AuthenticationStatus, "unlocked">;
  message: string | null;
  onRetry: () => void;
};

export function LockScreen({ status, message, onRetry }: Props) {
  const [pulse] = useState(() => new Animated.Value(1));
  const authenticating = status === "authenticating";
  const hasError = Boolean(message);

  useEffect(() => {
    if (!authenticating) {
      pulse.setValue(1);
      return undefined;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.08,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => {
      animation.stop();
      pulse.setValue(1);
    };
  }, [authenticating, pulse]);

  return (
    <SafeAreaView
      edges={["top", "bottom", "left", "right"]}
      style={styles.safe}
    >
      <AtmosphericGlow />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.badge}>
            <AppIcon name="lock-outline" color={colors.primary} size={16} />
            <AppText variant="labelMd" style={styles.badgeText}>
              Modo Offline First
            </AppText>
          </View>
        </View>

        <View style={styles.center}>
          <View style={styles.brandBlock}>
            <View style={styles.brandIcon}>
              <AppIcon name="wallet" color={colors.primary} size={32} />
            </View>
            <View style={styles.brandCopy}>
              <AppText variant="headline">Mis Finanzas</AppText>
              <AppText muted style={styles.centerText}>
                Tu información financiera está protegida en este dispositivo con
                la seguridad nativa de Android.
              </AppText>
            </View>
          </View>

          <SurfaceCard style={styles.card}>
            <Pressable
              accessibilityLabel={
                authenticating
                  ? "Verificando identidad"
                  : "Verificar identidad con biometría"
              }
              accessibilityRole="button"
              disabled={authenticating}
              onPress={onRetry}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <Animated.View
                style={[
                  styles.ring,
                  hasError && styles.errorRing,
                  { transform: [{ scale: pulse }] },
                ]}
              >
                <AppIcon
                  name={hasError ? "shield-alert-outline" : "fingerprint"}
                  color={hasError ? colors.expense : colors.primary}
                  size={40}
                />
              </Animated.View>
            </Pressable>

            <View style={styles.cardCopy}>
              <AppText variant="title" style={styles.centerText}>
                {status === "unavailable"
                  ? "Seguridad no configurada"
                  : authenticating
                    ? "Verificando identidad"
                    : "Verifica tu identidad"}
              </AppText>
              <AppText variant="small" muted style={styles.centerText}>
                Usa tu huella digital o el desbloqueo biométrico del sistema
                para acceder.
              </AppText>
            </View>

            {message ? (
              <View style={styles.alertWrap}>
                <InfoBanner
                  title={
                    status === "unavailable"
                      ? "Bloqueo del dispositivo requerido"
                      : "Autenticación cancelada o fallida"
                  }
                  text={message}
                  tone="expense"
                />
              </View>
            ) : null}
          </SurfaceCard>
        </View>

        <View style={styles.footer}>
          {authenticating ? (
            <View style={styles.waiting}>
              <ActivityIndicator color={colors.primary} />
              <AppText variant="label" style={{ color: colors.primaryText }}>
                Verificando identidad…
              </AppText>
            </View>
          ) : (
            <ActionButton
              title={message ? "Volver a intentarlo" : "Desbloquear aplicación"}
              icon="fingerprint"
              onPress={onRetry}
            />
          )}
          <AppText variant="small" muted style={styles.centerText}>
            Gestionado por el sistema biométrico de Android
          </AppText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  content: {
    flexGrow: 1,
    gap: 24,
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 24,
  },
  header: { alignItems: "flex-start", paddingTop: 4 },
  badge: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: radii.pill,
    borderWidth: 1,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  badgeText: { color: colors.muted },
  center: { alignItems: "center", gap: 20, marginVertical: "auto" },
  brandBlock: { alignItems: "center", gap: 12 },
  brandIcon: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderRadius: radii.xxl,
    borderWidth: 1,
    height: 64,
    justifyContent: "center",
    width: 64,
  },
  brandCopy: { alignItems: "center", gap: 4 },
  centerText: { maxWidth: 320, textAlign: "center" },
  card: {
    alignItems: "center",
    gap: 16,
    padding: 20,
    width: "100%",
  },
  ring: {
    alignItems: "center",
    backgroundColor: colors.primaryContainer,
    borderColor: colors.primary,
    borderRadius: 99,
    borderWidth: 1,
    height: 80,
    justifyContent: "center",
    width: 80,
  },
  errorRing: {
    backgroundColor: colors.expenseContainer,
    borderColor: colors.expense,
  },
  cardCopy: { alignItems: "center", gap: 4 },
  alertWrap: { width: "100%" },
  footer: { gap: 12, paddingBottom: 8 },
  waiting: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    minHeight: 52,
  },
  pressed: { opacity: 0.8 },
});
