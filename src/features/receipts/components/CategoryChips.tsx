import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon } from '../../../components/Icon';
import { colors, radius, spacing, typography } from '../../../theme';
import type { Category } from '../../../types';

interface Props {
  categories: Category[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function CategoryChips({ categories, selectedId, onSelect }: Props) {
  return (
    <View style={styles.wrap}>
      {categories.map(c => {
        const selected = c.id === selectedId;
        return (
          <Pressable
            key={c.id}
            onPress={() => onSelect(c.id)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={c.name}
            style={[styles.chip, selected && styles.chipSelected]}>
            <Icon name={c.icon ?? 'other'} size={16} color={selected ? colors.textInverse : colors.primary} />
            <Text style={[styles.label, selected && styles.labelSelected]}>{c.name}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryLight,
    minHeight: 40,
  },
  chipSelected: { backgroundColor: colors.primary },
  label: { ...typography.bodyStrong, color: colors.primary },
  labelSelected: { color: colors.textInverse },
});
