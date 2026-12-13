import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radii } from '../theme';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';

type TransactionRowProps = { title: string; detail: string; amount: string; icon: string; kind: 'income' | 'expense'; onPress?: () => void };

/** Movement card: round tinted icon, title/detail and a signed amount. Render rows inside a gap-8 column. */
export function TransactionRow({ title, detail, amount, icon, kind, onPress }: TransactionRowProps) {
  const income = kind === 'income';
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.icon, { backgroundColor: income ? colors.incomeContainer : colors.expenseContainer }]}>
        <AppIcon name={icon} color={income ? colors.income : colors.expense} size={20} />
      </View>
      <View style={styles.text}>
        <AppText variant="label" numberOfLines={1}>{title}</AppText>
        <AppText variant="small" muted numberOfLines={1}>{detail}</AppText>
      </View>
      <AppText variant="label" numberOfLines={1} style={[styles.amount, { color: income ? colors.incomeText : colors.expense }]}>{amount}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderRadius: radii.lg, borderWidth: 1, flexDirection: 'row', gap: 12, padding: 12 },
  pressed: { borderColor: colors.primary },
  icon: { alignItems: 'center', borderRadius: 99, height: 40, justifyContent: 'center', width: 40 },
  text: { flex: 1, minWidth: 0 },
  amount: { flexShrink: 0, maxWidth: '45%', textAlign: 'right' },
});
