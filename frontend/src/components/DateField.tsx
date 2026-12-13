import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable, StyleSheet, View } from 'react-native';

import { colors, fonts, radii } from '../theme';
import {
  MONTH_NAMES,
  MONTH_SHORT_NAMES,
  WEEKDAY_SHORT_NAMES,
  buildMonthGrid,
  formatDateISO,
  formatDisplayDate,
  parseDateParts,
  todayLocal,
} from '../utils/dates';
import { AppIcon } from './AppIcon';
import { AppText } from './AppText';
import { useSheetOverlay } from './SheetModal';

type PickerMode = 'days' | 'months' | 'years';

type DateFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  optional?: boolean;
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

export function DateField({
  label,
  value,
  onChange,
  placeholder = 'Seleccionar fecha',
  optional = false,
}: DateFieldProps) {
  const sheetOverlay = useSheetOverlay();
  const today = todayLocal();
  const initial = parseDateParts(value) ?? parseDateParts(today) ?? { year: 2026, month: 1, day: 1 };

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const [viewMode, setViewMode] = useState<PickerMode>('days');
  const [yearPageStart, setYearPageStart] = useState(Math.max(MIN_YEAR, initial.year - 4));
  const wasOpenRef = useRef(false);

  const close = useCallback(() => {
    setOpen(false);
  }, []);

  const openPicker = () => {
    Keyboard.dismiss();
    const anchor = parseDateParts(value) ?? parseDateParts(todayLocal()) ?? { year: 2026, month: 1, day: 1 };
    setViewYear(anchor.year);
    setViewMonth(anchor.month);
    setYearPageStart(Math.max(MIN_YEAR, Math.min(MAX_YEAR - 11, anchor.year - 4)));
    setViewMode('days');
    setOpen(true);
  };

  const selectDate = useCallback(
    (iso: string) => {
      onChange(iso);
      setOpen(false);
    },
    [onChange],
  );

  const goPrevious = useCallback(() => {
    if (viewMode === 'days') {
      if (viewMonth === 1) {
        if (viewYear > MIN_YEAR) {
          setViewYear((y) => y - 1);
          setViewMonth(12);
        }
      } else {
        setViewMonth((m) => m - 1);
      }
      return;
    }
    if (viewMode === 'months') {
      setViewYear((y) => Math.max(MIN_YEAR, y - 1));
      return;
    }
    setYearPageStart((start) => Math.max(MIN_YEAR, start - 12));
  }, [viewMode, viewMonth, viewYear]);

  const goNext = useCallback(() => {
    if (viewMode === 'days') {
      if (viewMonth === 12) {
        if (viewYear < MAX_YEAR) {
          setViewYear((y) => y + 1);
          setViewMonth(1);
        }
      } else {
        setViewMonth((m) => m + 1);
      }
      return;
    }
    if (viewMode === 'months') {
      setViewYear((y) => Math.min(MAX_YEAR, y + 1));
      return;
    }
    setYearPageStart((start) => Math.min(MAX_YEAR - 11, start + 12));
  }, [viewMode, viewMonth, viewYear]);

  const toggleMode = useCallback(() => {
    if (viewMode === 'days') {
      setViewMode('months');
    } else if (viewMode === 'months') {
      setYearPageStart(Math.max(MIN_YEAR, Math.min(MAX_YEAR - 11, viewYear - 4)));
      setViewMode('years');
    } else {
      setViewMode('days');
    }
  }, [viewMode, viewYear]);

  const selectedParts = parseDateParts(value);
  const weeks = chunk(buildMonthGrid(viewYear, viewMonth), 7);
  const monthRows = chunk(
    MONTH_SHORT_NAMES.map((name, index) => ({ name, month: index + 1 })),
    3,
  );
  const yearRows = chunk(
    Array.from({ length: 12 }, (_, index) => yearPageStart + index).filter((y) => y <= MAX_YEAR),
    3,
  );

  const headerTitle =
    viewMode === 'days'
      ? `${MONTH_NAMES[viewMonth - 1]} ${viewYear}`
      : viewMode === 'months'
        ? `${viewYear}`
        : `${yearPageStart} – ${Math.min(MAX_YEAR, yearPageStart + 11)}`;

  const calendarCard = (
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
          accessibilityLabel={`Cambiar vista de calendario: ${headerTitle}`}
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

      {viewMode === 'days' ? (
        <View style={styles.grid}>
          <View style={styles.row}>
            {WEEKDAY_SHORT_NAMES.map((dayName) => (
              <View key={dayName} style={styles.cell}>
                <AppText variant="small" muted style={styles.weekday}>
                  {dayName}
                </AppText>
              </View>
            ))}
          </View>
          {weeks.map((week, weekIndex) => (
            <View key={`w-${weekIndex}`} style={styles.row}>
              {week.map((day, dayIndex) => {
                if (day === null) {
                  return <View key={`e-${weekIndex}-${dayIndex}`} style={styles.cell} />;
                }
                const iso = formatDateISO(viewYear, viewMonth, day);
                const isSelected = iso === value;
                const isToday = iso === today;
                return (
                  <View key={iso} style={styles.cell}>
                    <Pressable
                      accessibilityLabel={formatDisplayDate(iso)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => selectDate(iso)}
                      style={({ pressed }) => [
                        styles.dayPill,
                        isToday && !isSelected && styles.todayPill,
                        isSelected && styles.selectedPill,
                        pressed && styles.pressed,
                      ]}
                    >
                      <AppText
                        variant="body"
                        style={[
                          styles.dayText,
                          isToday && !isSelected && styles.todayText,
                          isSelected && styles.selectedText,
                        ]}
                      >
                        {day}
                      </AppText>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ))}
        </View>
      ) : null}

      {viewMode === 'months' ? (
        <View style={styles.grid}>
          {monthRows.map((row, rowIndex) => (
            <View key={`m-${rowIndex}`} style={styles.row}>
              {row.map((item) => {
                const isSelected =
                  selectedParts?.year === viewYear && selectedParts.month === item.month;
                const isCurrentView = item.month === viewMonth;
                return (
                  <Pressable
                    key={item.month}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      setViewMonth(item.month);
                      setViewMode('days');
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
                        isCurrentView && !isSelected && styles.todayText,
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
      ) : null}

      {viewMode === 'years' ? (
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
                        isCurrentView && !isSelected && styles.todayText,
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
      ) : null}

      <View style={styles.footer}>
        <View style={styles.footerLeft}>
          <Pressable
            accessibilityRole="button"
            onPress={() => selectDate(todayLocal())}
            style={({ pressed }) => [styles.footerAction, styles.todayAction, pressed && styles.pressed]}
          >
            <AppText variant="label" style={styles.todayText}>
              Hoy
            </AppText>
          </Pressable>
          {optional && value ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => selectDate('')}
              style={({ pressed }) => [styles.footerAction, pressed && styles.pressed]}
            >
              <AppText variant="label" style={{ color: colors.expense }}>
                Quitar
              </AppText>
            </Pressable>
          ) : null}
        </View>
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
      sheetOverlay.setOverlay({ node: calendarCard, onClose: close });
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      sheetOverlay.setOverlay(null);
    }
    // calendarCard is reconstructed from the reactive calendar state listed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetOverlay, open, viewYear, viewMonth, viewMode, yearPageStart, value, optional, close]);

  useEffect(
    () => () => {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        sheetOverlay?.setOverlay(null);
      }
    },
    [sheetOverlay],
  );

  const displayText = value ? formatDisplayDate(value) : placeholder;

  return (
    <View style={styles.field}>
      <AppText variant="labelMd" style={styles.label}>
        {label}
      </AppText>
      <View style={styles.inputWrap}>
        <Pressable
          accessibilityLabel={`${label}: ${displayText}`}
          accessibilityRole="button"
          onPress={openPicker}
          style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
        >
          <AppIcon name="calendar-month-outline" color={colors.subtle} size={20} />
          <AppText style={[styles.valueText, !value && styles.placeholderText]} numberOfLines={1}>
            {displayText}
          </AppText>
          {!(optional && value) ? (
            <AppIcon name="chevron-down" color={colors.subtle} size={20} />
          ) : null}
        </Pressable>
        {optional && value ? (
          <Pressable
            accessibilityLabel={`Quitar ${label}`}
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => onChange('')}
            style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}
          >
            <AppIcon name="close-circle-outline" color={colors.subtle} size={20} />
          </Pressable>
        ) : null}
      </View>

      {!sheetOverlay ? (
        <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
          <View style={styles.modalOverlay}>
            <Pressable accessibilityLabel="Cerrar calendario" style={styles.scrim} onPress={close} />
            {calendarCard}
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
    backgroundColor: colors.background,
    borderColor: colors.outlineVariant,
    borderRadius: radii.input,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 14,
  },
  trigger: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 10,
    minHeight: 46,
  },
  valueText: {
    color: colors.text,
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  placeholderText: { color: colors.subtle },
  clearButton: { padding: 2 },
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
  grid: { gap: 6 },
  row: { flexDirection: 'row', gap: 4 },
  cell: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  weekday: { fontFamily: fonts.semibold, paddingVertical: 4, textAlign: 'center' },
  dayPill: {
    alignItems: 'center',
    borderRadius: 19,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  todayPill: {
    backgroundColor: colors.primaryContainer,
    borderColor: colors.primary,
    borderWidth: 1,
  },
  selectedPill: { backgroundColor: colors.primary },
  dayText: { color: colors.text, fontFamily: fonts.medium },
  todayText: { color: colors.primaryText, fontFamily: fonts.semibold },
  selectedText: { color: colors.text, fontFamily: fonts.semibold },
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
  footer: {
    alignItems: 'center',
    borderTopColor: colors.outlineVariant,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  footerLeft: { flexDirection: 'row', gap: 8 },
  footerAction: { borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 8 },
  todayAction: { backgroundColor: colors.primaryContainer },
  pressed: { opacity: 0.75 },
});
