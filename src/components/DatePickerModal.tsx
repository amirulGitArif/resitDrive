import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../theme';
import { toISODate } from '../utils/date';
import { Button } from './Button';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MIN_YEAR = 2000;

interface Props {
  visible: boolean;
  /** YYYY-MM-DD */
  value: string;
  onConfirm: (isoDate: string) => void;
  onCancel: () => void;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Small dependency-free date picker. Future dates are not selectable (receipts are past). */
export function DatePickerModal({ visible, value, onConfirm, onCancel }: Props) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [selected, setSelected] = useState(value);

  useEffect(() => {
    if (visible) {
      const [y, m] = value.split('-').map(Number);
      setYear(y || today.getFullYear());
      setMonth((m || today.getMonth() + 1) - 1);
      setSelected(value);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, value]);

  const todayIso = toISODate(today);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = new Date(year, month, 1).getDay();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const canGoNext = year < today.getFullYear() || (year === today.getFullYear() && month < today.getMonth());
  const canGoPrev = year > MIN_YEAR || month > 0;

  const shiftMonth = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    setMonth(m);
    setYear(y);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Pressable onPress={() => canGoPrev && shiftMonth(-1)} style={styles.nav} accessibilityLabel="Previous month">
              <Text style={[styles.navText, !canGoPrev && styles.disabled]}>‹</Text>
            </Pressable>
            <Text style={styles.title}>
              {MONTHS[month]} {year}
            </Text>
            <Pressable onPress={() => canGoNext && shiftMonth(1)} style={styles.nav} accessibilityLabel="Next month">
              <Text style={[styles.navText, !canGoNext && styles.disabled]}>›</Text>
            </Pressable>
          </View>

          <View style={styles.row}>
            {WEEKDAYS.map((d, i) => (
              <Text key={i} style={styles.weekday}>
                {d}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((day, i) => {
              if (day === null) {
                return <View key={`b${i}`} style={styles.cell} />;
              }
              const iso = `${year}-${pad(month + 1)}-${pad(day)}`;
              const isFuture = iso > todayIso;
              const isSelected = iso === selected;
              return (
                <Pressable
                  key={iso}
                  disabled={isFuture}
                  onPress={() => setSelected(iso)}
                  style={[styles.cell, isSelected && styles.cellSelected]}
                  accessibilityLabel={iso}>
                  <Text style={[styles.dayText, isSelected && styles.dayTextSelected, isFuture && styles.disabled]}>
                    {day}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actions}>
            <Button title="Cancel" variant="ghost" onPress={onCancel} style={styles.actionBtn} />
            <Button title="Today" variant="secondary" onPress={() => onConfirm(todayIso)} style={styles.actionBtn} />
            <Button title="Done" onPress={() => onConfirm(selected)} style={styles.actionBtn} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: spacing.lg },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.md },
  nav: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  navText: { fontSize: 28, color: colors.primary },
  title: { ...typography.heading, color: colors.text },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', ...typography.caption, color: colors.textSecondary, marginBottom: spacing.xs },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
  cellSelected: { backgroundColor: colors.primary },
  dayText: { ...typography.body, color: colors.text },
  dayTextSelected: { color: colors.textInverse, fontWeight: '700' },
  disabled: { opacity: 0.3 },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  actionBtn: { flex: 1, paddingHorizontal: spacing.sm },
});
