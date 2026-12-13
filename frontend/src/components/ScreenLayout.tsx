import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '../theme';
import type { MainTab } from '../types/navigation';
import { AtmosphericGlow } from './AtmosphericGlow';
import { BottomNav } from './BottomNav';

type ScreenLayoutProps = {
  children: ReactNode;
  tab?: MainTab;
  /** Adds the blue atmospheric glow behind the first screenful (dashboard). */
  glow?: boolean;
};

const GLOW_HEIGHT = 340;

export function ScreenLayout({ children, tab, glow }: ScreenLayoutProps) {
  const insets = useSafeAreaInsets();
  return (
    // With the glow the status-bar area is painted by the gradient itself, so the top inset moves into the content.
    <SafeAreaView edges={glow ? ['bottom', 'left', 'right'] : ['top', 'bottom', 'left', 'right']} style={styles.safe}>
      <View style={styles.page}>
        <ScrollView
          contentContainerStyle={[styles.content, glow && { paddingTop: spacing.page + insets.top }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {glow ? <AtmosphericGlow style={{ bottom: undefined, height: GLOW_HEIGHT + insets.top }} /> : null}
          {children}
        </ScrollView>
        {tab ? <BottomNav active={tab} /> : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: colors.background, flex: 1 },
  page: { backgroundColor: colors.background, flex: 1 },
  // Bottom padding keeps the last card clear of the fixed navigation bar and the system gesture area.
  content: { padding: spacing.page, paddingBottom: spacing.xxxl + spacing.lg, width: '100%' },
});
