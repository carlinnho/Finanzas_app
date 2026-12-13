import { StyleSheet, View } from 'react-native';

import { colors, radii } from '../theme';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';

type InfoBannerProps = { text: string; tone?: 'primary' | 'expense' | 'savings'; title?: string };

export function InfoBanner({ text, tone = 'primary', title }: InfoBannerProps) {
  const palette =
    tone === 'expense'
      ? { background: colors.expenseContainer, border: `${colors.expense}4D`, icon: colors.expenseText, title: colors.onExpenseContainer, iconName: 'alert-circle-outline' }
      : tone === 'savings'
        ? { background: colors.savingsContainer, border: colors.savingsContainer, icon: colors.primaryText, title: colors.text, iconName: 'information-outline' }
        : { background: colors.surface, border: colors.outlineVariant, icon: colors.primary, title: colors.text, iconName: 'information-outline' };
  return (
    <View accessibilityRole={tone === 'expense' ? 'alert' : undefined} style={[styles.box, { backgroundColor: palette.background, borderColor: palette.border }]}>
      <AppIcon name={palette.iconName} color={palette.icon} size={20} />
      <View style={styles.copy}>
        {title ? <AppText variant="label" style={{ color: palette.title }}>{title}</AppText> : null}
        <AppText variant="small" style={{ color: tone === 'expense' && !title ? colors.onExpenseContainer : colors.muted }}>{text}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'flex-start', borderRadius: radii.lg, borderWidth: 1, flexDirection: 'row', gap: 8, padding: 12 },
  copy: { flex: 1, gap: 4 },
});
