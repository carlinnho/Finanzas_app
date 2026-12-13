import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, View } from 'react-native';

import { colors, fonts, radii } from '../theme';
import {
  MONTH_SHORT_NAMES,
  currentPeriod,
  formatPeriodISO,
  parsePeriodParts,
  periodLabel,
} from '../utils/dates';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';
import { useSheetOverlay } from './SheetModal';

type PickerMode = 'months' | 'years';

type PeriodFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

const MIN_YEAR = 1900;
const MAX_YEAR = 2200;

function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size));
  }
  return rows;
}

export function PeriodField({
  label,
  value,
  onChange,
  placeholder = 'Seleccionar periodo',
}: PeriodFieldProps) {
  const sheetOverlay = useSheetOverlay();
  const activePeriod = currentPeriod();
  const initial = parsePeriodParts(value) ?? parsePeriodParts(activePeriod) ?? { year: 2026, month: 1 };

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMode, setViewMode] = useState<PickerMode>('months');
  const [yearPageStart, setYearPageStart] = useState(Math.max(MIN_YEAR, initial.year - 4));
  const wasOpenRef = useRef(false);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  const openPicker = () => {
    Keyboard.dismiss();
    const anchor = parsePeriodParts(value) ?? parsePeriodParts(currentPeriod()) ?? { year: 2026, month: 1 };
    setViewYear(anchor.year);
    setYearPageStart(Math.max(MIN_YEAR, Math.min(MAX_YEAR - 11, anchor.year - 4)));
    setViewMode('months');
    setOpen(true);
  };

  const selectPeriod = useCallback(
    (period: string) => {
      onChange(period);
      setOpen(false);
    },
    [onChange],
  );

  const goPrevious = useCallback(() => {
    if (viewMode === 'months') {
      setViewYear((y) => Math.max(MIN_YEAR, y - 1));
    } else {
      setYearPageStart((start) => Math.max(MIN_YEAR, start - 12));
    }
  }, [viewMode]);

  const goNext = useCallback(() => {
    if (viewMode === 'months') {
      setViewYear((y) => Math.min(MAX_YEAR, y + 1));
    } else {
      setYearPageStart((start) => Math.min(MAX_YEAR - 11, start + 12));
    }
  }, [viewMode]);

  const toggleMode = useCallback(() => {
    if (viewMode === 'months') {
      setYearPageStart(Math.max(MIN_YEAR, Math.min(MAX_YEAR - 11, viewYear - 4)));
      setViewMode('years');
    } else {
      setViewMode('months');
    }
  }, [viewMode, viewYear]);

  const selectedParts = parsePeriodParts(value);
  const monthRows = chunk(
    MONTH_SHORT_NAMES.map((name, index) => ({ name, month: index + 1 })),
    3,
  );
  const yearRows = chunk(
    Array.from({ length: 12 }, (_, index) => yearPageStart + index).filter((y) => y <= MAX_YEAR),
    3,
  );

  const headerTitle =
    viewMode === 'months' ? `${viewYear}` : `${yearPageStart} – ${Math.min(MAX_YEAR, yearPageStart + 11)}`;

  const pickerCard = (
    <View style={styles.card}>
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Anterior"
          accessibilityRole="button"
          onPress={goPrevious}
          style={({ pressed }) => [styles.navButton, pressed && styles.pressed]}
        >
          <AppIcon name="chevron-left" color={colors.text} size={22} />
        </Pressable>
        <Pressable
          accessibilityLabel={`Cambiar año: ${headerTitle}`}
          accessibilityRole="button"
          onPress={toggleMode}
          style={({ pressed }) => [styles.titleButton, pressed && styles.pressed]}
        >
          <AppText variant="title" style={styles.titleText}>
            {headerTitle}
          </AppText>
          <AppIcon
            name={viewMode === 'years' ? 'chevron-up' : 'chevron-down'}
            color={colors.primaryText}
            size={18}
          />
        </Pressable>
        <Pressable
          accessibilityLabel="Siguiente"
          accessibilityRole="button"
          onPress={goNext}
          style={({ pressed }) => [styles.navButton, pressed && styles.pressed]}
        >
          <AppIcon name="chevron-right" color={colors.text} size={22} />
        </Pressable>
      </View>

      {viewMode === 'months' ? (
        <View style={styles.grid}>
          {monthRows.map((row, rowIndex) => (
            <View key={`m-${rowIndex}`} style={styles.row}>
              {row.map((item) => {
                const period = formatPeriodISO(viewYear, item.month);
                const isSelected = period === value;
                const isCurrent = period === activePeriod;
                return (
                  <Pressable
                    key={period}
                    accessibilityLabel={periodLabel(period)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => selectPeriod(period)}
                    style={({ pressed }) => [
                      styles.optionCell,
                      isCurrent && !isSelected && styles.optionActive,
                      isSelected && styles.optionSelected,
                      pressed && styles.pressed,
                    ]}
                  >
                    <AppText
                      variant="label"
                      style={[
                        isCurrent && !isSelected && styles.activeText,
                        isSelected && styles.selectedText,
                      ]}
                    >
                      {item.name}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.grid}>
          {yearRows.map((row, rowIndex) => (
            <View key={`y-${rowIndex}`} style={styles.row}>
              {row.map((year) => {
                const isSelected = selectedParts?.year === year;
                const isCurrentView = year === viewYear;
                return (
                  <Pressable
                    key={year}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      setViewYear(year);
                      setViewMode('months');
                    }}
                    style={({ pressed }) => [
                      styles.optionCell,
                      isCurrentView && !isSelected && styles.optionActive,
                      isSelected && styles.optionSelected,
                      pressed && styles.pressed,
                    ]}
                  >
                    <AppText
                      variant="label"
                      style={[
                        isCurrentView && !isSelected && styles.activeText,
                        isSelected && styles.selectedText,
                      ]}
                    >
                      {year}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>
      )}

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          onPress={() => selectPeriod(currentPeriod())}
          style={({ pressed }) => [styles.footerAction, styles.todayAction, pressed && styles.pressed]}
        >
          <AppText variant="label" style={styles.activeText}>
            Mes actual
          </AppText>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={close}
          style={({ pressed }) => [styles.footerAction, pressed && styles.pressed]}
        >
          <AppText variant="label" muted>
            Cerrar
          </AppText>
        </Pressable>
      </View>
    </View>
  );

  useEffect(() => {
    if (!sheetOverlay) return;
    if (open) {
      wasOpenRef.current = true;
      sheetOverlay.setOverlay({ node: pickerCard, onClose: close });
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      sheetOverlay.setOverlay(null);
    }
    // pickerCard is reconstructed from the reactive calendar state listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOverlay, open, viewYear, viewMode, yearPageStart, value, close]);

  useEffect(
    () => () => {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        sheetOverlay?.setOverlay(null);
      }
    },
    [sheetOverlay],
  );

  const displayText = value ? periodLabel(value) : placeholder;

  return (
    <View style={styles.field}>
      <AppText variant="labelMd" style={styles.label}>
        {label}
      </AppText>
      <Pressable
        accessibilityLabel={`${label}: ${displayText}`}
        accessibilityRole="button"
        onPress={openPicker}
        style={({ pressed }) => [styles.inputWrap, pressed && styles.inputPressed]}
      >
        <AppIcon name="calendar-month-outline" color={colors.subtle} size={20} />
        <AppText style={[styles.valueText, !value && styles.placeholderText]} numberOfLines={1}>
          {displayText}
        </AppText>
        <AppIcon name="chevron-down" color={colors.subtle} size={20} />
      </Pressable>

      {!sheetOverlay ? (
        <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
          <View style={styles.modalOverlay}>
            <Pressable accessibilityLabel="Cerrar selector de periodo" style={styles.scrim} onPress={close} />
            {pickerCard}
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4 },
  label: { color: colors.muted },
  inputWrap: {
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: radii.input,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  inputPressed: { borderColor: colors.primary },
  valueText: {
    color: colors.text,
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  placeholderText: { color: colors.subtle },
  modalOverlay: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
    borderRadius: radii.xxl,
    borderWidth: 1,
    gap: 14,
    maxWidth: 360,
    padding: 18,
    width: '100%',
  },
  header: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  navButton: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.outlineVariant,
    borderRadius: radii.input,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  titleButton: {
    alignItems: 'center',
    backgroundColor: colors.primaryContainer,
    borderColor: colors.primary,
    borderRadius: radii.pill,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  titleText: { color: colors.onPrimaryContainer, fontSize: 15 },
  grid: { gap: 8 },
  row: { flexDirection: 'row', gap: 8 },
  optionCell: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.outlineVariant,
    borderRadius: radii.md,
    borderWidth: 1,
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 10,
  },
  optionActive: {
    backgroundColor: colors.primaryContainer,
    borderColor: colors.primary,
    borderWidth: 1,
  },
  optionSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  activeText: { color: colors.primaryText, fontFamily: fonts.semibold },
  selectedText: { color: colors.text, fontFamily: fonts.semibold },
  footer: {
    alignItems: 'center',
    borderTopColor: colors.outlineVariant,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  footerAction: { borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 8 },
  todayAction: { backgroundColor: colors.primaryContainer },
  pressed: { opacity: 0.75 },
});
