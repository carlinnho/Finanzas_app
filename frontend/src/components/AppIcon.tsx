import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';

import { colors } from '../theme';

type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

type AppIconProps = {
  name: string;
  color?: string;
  size?: number;
};

export function AppIcon({ name, color = colors.text, size = 20 }: AppIconProps) {
  return <MaterialCommunityIcons name={name as IconName} color={color} size={size} accessible={false} importantForAccessibility="no" />;
}
