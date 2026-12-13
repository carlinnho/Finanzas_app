import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '../theme';

type AtmosphericGlowProps = { style?: StyleProp<ViewStyle> };

/**
 * The prototype's `radial-gradient(circle at 15% 0%, rgba(92,124,255,.28) 0%, transparent 60%)`,
 * drawn with react-native-svg so it needs no extra native dependency.
 * Render it first inside a positioned container; it fills that container and ignores touches.
 */
export function AtmosphericGlow({ style }: AtmosphericGlowProps) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  // CSS circles default to "farthest-corner"; the stop at 60% therefore scales with that distance.
  const radius = 0.6 * Math.hypot(size.width * 0.85, size.height);
  return (
    <View
      pointerEvents="none"
      onLayout={(event) => setSize(event.nativeEvent.layout)}
      style={[StyleSheet.absoluteFill, style]}
    >
      {size.width > 0 && size.height > 0 ? (
        <Svg width={size.width} height={size.height}>
          <Defs>
            <RadialGradient id="atmosphericGlow" cx={size.width * 0.15} cy={0} r={radius} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={colors.primary} stopOpacity={0.28} />
              <Stop offset="1" stopColor={colors.background} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x="0" y="0" width={size.width} height={size.height} fill="url(#atmosphericGlow)" />
        </Svg>
      ) : null}
    </View>
  );
}
