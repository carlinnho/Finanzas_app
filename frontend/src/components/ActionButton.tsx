import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radii } from '../theme';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';

type ActionButtonProps = {
  title: string;
  onPress: () => void;
  icon?: string;
  /** Overrides the icon tint (e.g. income/expense glyphs on a neutral outline button). */
  iconColor?: string;
  variant?: 'primary' | 'outline' | 'subtle';
  tone?: 'primary' | 'income' | 'expense' | 'savings';
  disabled?: boolean;
  /** Smaller pill used in headers and dialog footers. */
  compact?: boolean;
};

// Solid fills: white CTA for primary/savings, semantic fills for income/expense.
const solid = {
  primary: { background: colors.cta, foreground: colors.onCta },
  savings: { background: colors.cta, foreground: colors.onCta },
  income: { background: colors.income, foreground: colors.onIncome },
  expense: { background: colors.expense, foreground: colors.onExpense },
} as const;

// Outline: surface pill with a hairline in the tone. Neutral tones keep on-surface text.
const outline = {
  primary: { border: colors.primary, foreground: colors.text },
  savings: { border: colors.primary, foreground: colors.text },
  income: { border: colors.income, foreground: colors.income },
  expense: { border: colors.expense, foreground: colors.expense },
} as const;

export function ActionButton({
  title,
  onPress,
  icon,
  iconColor,
  variant = 'primary',
  tone = 'primary',
  disabled,
  compact,
}: ActionButtonProps) {
  const filled = variant === 'primary';
  const subtle = variant === 'subtle';
  const foreground = filled ? solid[tone].foreground : subtle ? colors.muted : outline[tone].foreground;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.compact,
        filled && { backgroundColor: solid[tone].background },
        variant === 'outline' && { backgroundColor: colors.surface, borderColor: outline[tone].border, borderWidth: 1 },
        subtle && styles.subtle,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.content}>
        {icon ? <AppIcon name={icon} size={compact ? 18 : 20} color={iconColor ?? foreground} /> : null}
        <AppText variant={compact ? 'labelMd' : 'label'} style={{ color: foreground }}>
          {title}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', borderRadius: radii.pill, justifyContent: 'center', minHeight: 52, paddingHorizontal: 20, paddingVertical: 16 },
  compact: { minHeight: 40, paddingHorizontal: 16, paddingVertical: 8 },
  subtle: { backgroundColor: 'transparent' },
  content: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'center' },
  pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  disabled: { opacity: 0.45 },
});
