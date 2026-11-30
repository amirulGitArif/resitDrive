import React, { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../theme';

interface Props {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  dark?: boolean;
}

export function FlowHeader({ title, subtitle, onBack, right, dark }: Props) {
  const insets = useSafeAreaInsets();
  const fg = dark ? colors.textInverse : colors.text;
  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.sm }]}>
      <Pressable
        onPress={onBack}
        disabled={!onBack}
        style={styles.side}
        accessibilityRole="button"
        accessibilityLabel="Back">
        {onBack ? <Text style={[styles.back, { color: fg }]}>‹</Text> : null}
      </Pressable>
      <View style={styles.center}>
        <Text style={[styles.title, { color: fg }]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: dark ? '#C9D3E0' : colors.textSecondary }]}>{subtitle}</Text>
        ) : null}
      </View>
      <View style={styles.side}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, paddingBottom: spacing.sm },
  side: { width: 56, height: 44, alignItems: 'center', justifyContent: 'center' },
  back: { fontSize: 34, lineHeight: 36 },
  center: { flex: 1, alignItems: 'center' },
  title: { ...typography.heading },
  subtitle: { ...typography.caption },
});
