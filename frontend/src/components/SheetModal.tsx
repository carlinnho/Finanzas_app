import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, radii } from '../theme';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';

type SheetOverlayEntry = { node: ReactNode; onClose: () => void } | null;
type SheetOverlayContextValue = {
  setOverlay: (entry: SheetOverlayEntry) => void;
};

const SheetOverlayContext = createContext<SheetOverlayContextValue | null>(null);

export function useSheetOverlay() {
  return useContext(SheetOverlayContext);
}

type SheetModalProps = { visible: boolean; title: string; onClose: () => void; children: ReactNode };

export function SheetModal({ visible, title, onClose, children }: SheetModalProps) {
  const [overlay, setOverlay] = useState<SheetOverlayEntry>(null);
  const overlayContext = useMemo(() => ({ setOverlay }), []);
  const activeOverlay = visible ? overlay : null;

  const closeSheet = () => {
    setOverlay(null);
    onClose();
  };

  const handleRequestClose = () => {
    if (activeOverlay) {
      activeOverlay.onClose();
      return;
    }
    closeSheet();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleRequestClose}>
      <SafeAreaView edges={['bottom']} style={styles.safe}>
        <Pressable style={styles.scrim} onPress={closeSheet} />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <AppText variant="title" style={{ flex: 1 }}>{title}</AppText>
            <Pressable accessibilityLabel="Cerrar" accessibilityRole="button" hitSlop={8} onPress={closeSheet}>
              <AppIcon name="close" color={colors.muted} />
            </Pressable>
          </View>
          <SheetOverlayContext.Provider value={overlayContext}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
              {children}
            </ScrollView>
          </SheetOverlayContext.Provider>
        </View>
        {activeOverlay ? (
          <View style={styles.overlayLayer}>
            <Pressable accessibilityLabel="Cerrar selector" style={styles.overlayScrim} onPress={activeOverlay.onClose} />
            {activeOverlay.node}
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'flex-end' },
  scrim: { backgroundColor: colors.scrim, ...StyleSheet.absoluteFill },
  sheet: { backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderTopLeftRadius: radii.xxl, borderTopRightRadius: radii.xxl, borderTopWidth: 1, maxHeight: '88%', paddingHorizontal: 20, paddingTop: 20 },
  header: { alignItems: 'center', flexDirection: 'row', gap: 12, marginBottom: 16 },
  content: { gap: 16, paddingBottom: 32 },
  overlayLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 10 },
  overlayScrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
});
