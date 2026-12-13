import { Pressable, StyleSheet, View } from 'react-native';

import { useAppNavigation } from '../navigation/useAppNavigation';
import { colors, radii } from '../theme';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';

type PageHeaderProps = {
  title: string;
  back?: boolean;
  /** Secondary line under the title (tab screens). */
  subtitle?: string;
  /** Round icon button on the right. */
  rightIcon?: string;
  onRight?: () => void;
  /** White CTA pill on the right ("Crear", "Nueva meta"). Takes precedence over rightIcon. */
  rightLabel?: string;
  rightLabelIcon?: string;
  /** Small tinted pill beside the title (e.g. "Egreso"). */
  badge?: { label: string; background: string; color: string };
};

export function PageHeader({ title, back, subtitle, rightIcon, onRight, rightLabel, rightLabelIcon = 'plus', badge }: PageHeaderProps) {
  const navigation = useAppNavigation();
  return (
    <View style={styles.row}>
      {back ? (
        <Pressable accessibilityLabel="Volver" accessibilityRole="button" onPress={() => navigation.goBack()} style={styles.iconButton}>
          <AppIcon name="arrow-left" color={colors.text} />
        </Pressable>
      ) : null}
      <View style={styles.titleBlock}>
        <AppText accessibilityRole="header" variant={back ? 'headlineMd' : 'headline'} numberOfLines={2}>{title}</AppText>
        {subtitle ? <AppText variant="small" muted>{subtitle}</AppText> : null}
      </View>
      {badge ? (
        <View style={[styles.badge, { backgroundColor: badge.background }]}>
          <AppText variant="labelMd" style={{ color: badge.color }}>{badge.label}</AppText>
        </View>
      ) : null}
      {rightLabel && onRight ? (
        <Pressable accessibilityRole="button" onPress={onRight} style={({ pressed }) => [styles.cta, pressed && styles.pressed]}>
          <AppIcon name={rightLabelIcon} color={colors.onCta} size={18} />
          <AppText variant="labelMd" style={{ color: colors.onCta }}>{rightLabel}</AppText>
        </Pressable>
      ) : rightIcon && onRight ? (
        <Pressable accessibilityRole="button" onPress={onRight} style={styles.iconButton}>
          <AppIcon name={rightIcon} color={colors.primaryText} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: 12, marginBottom: 20, minHeight: 44 },
  titleBlock: { flex: 1, gap: 4 },
  iconButton: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderRadius: radii.pill, borderWidth: 1, height: 40, justifyContent: 'center', width: 40 },
  badge: { borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 4 },
  cta: { alignItems: 'center', backgroundColor: colors.cta, borderRadius: radii.pill, flexDirection: 'row', gap: 4, paddingHorizontal: 16, paddingVertical: 8 },
  pressed: { opacity: 0.85 },
});
