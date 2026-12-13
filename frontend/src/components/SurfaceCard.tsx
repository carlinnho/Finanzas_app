import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radii } from '../theme';

type SurfaceCardProps = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Highlights the card with the primary hairline (e.g. salary summary). */
  accent?: boolean;
};

export function SurfaceCard({ children, style, accent }: SurfaceCardProps) {
  return <View style={[styles.card, accent && styles.accent, style]}>{children}</View>;
}

// Flat card: surface fill, 1px outline-variant border, 15px radius and no elevation.
const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: 16,
  },
  accent: { borderColor: colors.primary },
});
