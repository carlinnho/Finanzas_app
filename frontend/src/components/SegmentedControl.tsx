import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radii } from '../theme';
import { AppText } from './AppText';

type SegmentedControlProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/** Two or three pill tabs inside a bordered track; the active one is the white CTA fill. */
export function SegmentedControl<T extends string>({ options, value, onChange }: SegmentedControlProps<T>) {
  return (
    <View accessibilityRole="tablist" style={styles.track}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={[styles.segment, selected && styles.selected]}
          >
            <AppText variant="labelMd" numberOfLines={1} style={{ color: selected ? colors.onCta : colors.muted }}>{option.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { backgroundColor: colors.background, borderColor: colors.outlineVariant, borderRadius: radii.pill, borderWidth: 1, flexDirection: 'row', gap: 4, padding: 4 },
  segment: { alignItems: 'center', borderRadius: radii.pill, flex: 1, minHeight: 36, justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 8 },
  selected: { backgroundColor: colors.cta },
});
