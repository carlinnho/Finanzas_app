import { Pressable, StyleSheet, View } from 'react-native';

import { colors } from '../theme';
import { AppText } from './AppText';

type SectionHeadingProps = { title: string; action?: string; onAction?: () => void; detail?: string; detailColor?: string };

export function SectionHeading({ title, action, onAction, detail, detailColor = colors.primaryText }: SectionHeadingProps) {
  return (
    <View style={styles.row}>
      <AppText variant="title" style={styles.title}>{title}</AppText>
      {detail ? <AppText variant="labelMd" style={{ color: detailColor }}>{detail}</AppText> : null}
      {action && onAction ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onAction}>
          <AppText variant="labelMd" style={styles.action}>{action}</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between', marginBottom: 12 },
  title: { flex: 1 },
  action: { color: colors.primaryText },
});
