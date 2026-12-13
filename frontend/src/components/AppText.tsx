import type { ReactNode } from 'react';
import { StyleSheet, Text, type TextProps } from 'react-native';

import { colors, fonts } from '../theme';

type Variant =
  | 'display'
  | 'displayMobile'
  | 'headline'
  | 'headlineMd'
  | 'title'
  | 'bodyLg'
  | 'body'
  | 'small'
  | 'label'
  | 'labelMd'
  | 'labelSm';

type AppTextProps = TextProps & {
  children: ReactNode;
  variant?: Variant;
  /** Secondary copy. Captions (`small`) use the subtler tone from the design system. */
  muted?: boolean;
};

export function AppText({ children, variant = 'body', muted, style, ...props }: AppTextProps) {
  return (
    <Text
      {...props}
      style={[styles.base, styles[variant], muted && (variant === 'small' || variant === 'labelSm' ? styles.subtle : styles.muted), style]}
    >
      {children}
    </Text>
  );
}

// Type scale from the Stitch tailwind config (size / line height / letter spacing / weight).
// Every figure uses tabular numerals so amounts, dates and percentages align and never jitter.
const styles = StyleSheet.create({
  base: { color: colors.text, fontFamily: fonts.regular, fontVariant: ['tabular-nums'] },
  display: { fontFamily: fonts.bold, fontSize: 36, lineHeight: 42, letterSpacing: -1.08 },
  displayMobile: { fontFamily: fonts.bold, fontSize: 32, lineHeight: 38, letterSpacing: -0.96 },
  headline: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.66 },
  headlineMd: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24, letterSpacing: -0.54 },
  title: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, letterSpacing: -0.2 },
  bodyLg: { fontSize: 15, lineHeight: 22 },
  body: { fontSize: 14, lineHeight: 20 },
  small: { fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20 },
  labelMd: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  labelSm: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.1 },
  muted: { color: colors.muted },
  subtle: { color: colors.subtle },
});
