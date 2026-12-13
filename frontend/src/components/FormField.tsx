import { useState } from 'react';
import { StyleSheet, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { colors, fonts, radii } from '../theme';
import { AppText } from './AppText';

type FormFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  prefix?: string;
  /**
   * default: label above a bordered input.
   * amount: large figure inside a card, with a tinted currency prefix (registration forms).
   */
  variant?: 'default' | 'amount';
  /** Tint for the currency prefix in the amount variant. */
  accent?: string;
};

export function FormField({ label, value, onChangeText, placeholder, keyboardType, prefix, variant = 'default', accent = colors.primaryText }: FormFieldProps) {
  const [focused, setFocused] = useState(false);
  if (variant === 'amount') {
    return (
      <View style={[styles.amountCard, focused && styles.focused]}>
        <AppText variant="labelMd" style={styles.amountLabel}>{label}</AppText>
        <View style={styles.amountRow}>
          {prefix ? <AppText variant="headline" style={{ color: accent }}>{prefix}</AppText> : null}
          <TextInput
            accessibilityLabel={label}
            keyboardType={keyboardType}
            onBlur={() => setFocused(false)}
            onChangeText={onChangeText}
            onFocus={() => setFocused(true)}
            placeholder={placeholder}
            placeholderTextColor={colors.subtle}
            selectionColor={colors.primary}
            style={styles.amountInput}
            value={value}
          />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.field}>
      <AppText variant="labelMd" style={styles.label}>{label}</AppText>
      <View style={[styles.inputWrap, focused && styles.focused]}>
        {prefix ? <AppText variant="label" style={styles.prefix}>{prefix}</AppText> : null}
        <TextInput
          accessibilityLabel={label}
          keyboardType={keyboardType}
          onBlur={() => setFocused(false)}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          placeholder={placeholder}
          placeholderTextColor={colors.subtle}
          selectionColor={colors.primary}
          style={styles.input}
          value={value}
        />
      </View>
    </View>
  );
}

// Inputs sit on the page background inside surface cards: bg-background, 1px outline-variant, 10px radius.
const styles = StyleSheet.create({
  field: { gap: 4 },
  label: { color: colors.muted },
  inputWrap: { alignItems: 'center', backgroundColor: colors.background, borderColor: colors.outlineVariant, borderRadius: radii.input, borderWidth: 1, flexDirection: 'row', minHeight: 48, paddingHorizontal: 16 },
  focused: { borderColor: colors.primary },
  prefix: { color: colors.subtle, marginRight: 8 },
  input: { color: colors.text, flex: 1, fontFamily: fonts.regular, fontSize: 14, fontVariant: ['tabular-nums'], minHeight: 46, paddingVertical: 12 },
  amountCard: { backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderRadius: radii.lg, borderWidth: 1, gap: 8, padding: 20 },
  amountLabel: { color: colors.muted },
  amountRow: { alignItems: 'center', flexDirection: 'row', gap: 8 },
  amountInput: { color: colors.text, flex: 1, fontFamily: fonts.bold, fontSize: 32, fontVariant: ['tabular-nums'], letterSpacing: -0.96, minHeight: 48, padding: 0 },
});
