import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '../theme';

type ProgressBarProps = {
  percent: number;
  color?: string;
  /** Savings progress uses the primary → secondary gradient from the design. */
  gradient?: boolean;
  height?: number;
};

const GRADIENT_ID = 'savings-progress-gradient';

export function ProgressBar({ percent, color = colors.primary, gradient, height = 6 }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(Number.isFinite(percent) ? percent : 0, 100));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
      style={[styles.track, { height }]}
    >
      <View style={[styles.fill, { height, width: `${clamped}%` }, !gradient && { backgroundColor: color }]}>
        {gradient ? (
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id={GRADIENT_ID} x1="0" y1="0" x2="1" y2="0.3">
                <Stop offset="0" stopColor={colors.primary} />
                <Stop offset="1" stopColor={colors.primaryText} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${GRADIENT_ID})`} />
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { backgroundColor: colors.background, borderRadius: 99, overflow: 'hidden', width: '100%' },
  fill: { borderRadius: 99, overflow: 'hidden' },
});
