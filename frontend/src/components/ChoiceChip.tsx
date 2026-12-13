import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radii } from '../theme';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';

type ChoiceChipProps = {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: string;
  /** Kept for API compatibility. The Stitch design uses one accent for every selection. */
  color?: string;
  /**
   * pill: filter/option pills (selected = white CTA fill).
   * tile: icon-over-label category card.
   * icon: square icon-only choice.
   */
  variant?: 'pill' | 'tile' | 'icon';
  accessibilityLabel?: string;
};

export function ChoiceChip({ label, selected, onPress, icon, variant = 'pill', accessibilityLabel }: ChoiceChipProps) {
  if (variant === 'icon') {
    return (
      <Pressable
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityRole="button"
        accessibilityState={{ selected: Boolean(selected) }}
        onPress={onPress}
        style={({ pressed }) => [styles.iconChoice, selected && styles.iconChoiceSelected, pressed && styles.pressed]}
      >
        <AppIcon name={icon ?? 'help-circle-outline'} color={selected ? colors.primary : colors.muted} size={20} />
      </Pressable>
    );
  }
  if (variant === 'tile') {
    return (
      <Pressable
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityRole="button"
        accessibilityState={{ selected: Boolean(selected) }}
        onPress={onPress}
        style={({ pressed }) => [styles.tile, selected && styles.tileSelected, pressed && styles.pressed]}
      >
        {icon ? <AppIcon name={icon} color={selected ? colors.primary : colors.subtle} size={24} /> : null}
        <AppText variant="labelMd" numberOfLines={2} style={styles.tileLabel}>
          {label}
        </AppText>
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}
    >
      <View style={styles.inner}>
        {icon ? <AppIcon name={icon} color={selected ? colors.onCta : colors.muted} size={16} /> : null}
        <AppText variant="labelMd" style={{ color: selected ? colors.onCta : colors.muted }}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { backgroundColor: 'transparent', borderColor: colors.outlineVariant, borderRadius: radii.pill, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 8 },
  chipSelected: { backgroundColor: colors.cta, borderColor: colors.cta },
  inner: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  tile: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderRadius: radii.lg, borderWidth: 1, flexBasis: '31%', flexGrow: 1, gap: 4, minWidth: 96, padding: 12 },
  tileSelected: { backgroundColor: colors.primaryContainer, borderColor: colors.primary },
  tileLabel: { textAlign: 'center' },
  iconChoice: { alignItems: 'center', backgroundColor: colors.background, borderColor: colors.outlineVariant, borderRadius: radii.md, borderWidth: 1, height: 44, justifyContent: 'center', width: 44 },
  iconChoiceSelected: { backgroundColor: colors.primaryContainer, borderColor: colors.primary },
  pressed: { opacity: 0.8 },
});
