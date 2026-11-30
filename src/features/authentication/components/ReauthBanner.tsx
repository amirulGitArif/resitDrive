import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { StyleSheet, Text } from 'react-native';
import type { MainTabParamList } from '../../../app/navigation/types';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { useAuthStore } from '../../../store/authStore';
import { colors, spacing, typography } from '../../../theme';

/** Shown when Google Drive needs to be reconnected. Receipts can still be captured meanwhile. */
export function ReauthBanner() {
  const status = useAuthStore(s => s.status);
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  if (status !== 'reauthRequired') {
    return null;
  }
  return (
    <Card style={styles.card}>
      <Text style={styles.title}>Google Drive needs to be reconnected</Text>
      <Text style={styles.body}>
        You can keep capturing receipts. They will upload once you reconnect.
      </Text>
      <Button
        title="Reconnect"
        variant="secondary"
        onPress={() => navigation.navigate('Settings')}
        style={styles.btn}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.warningLight, borderColor: colors.warningLight, marginBottom: spacing.lg },
  title: { ...typography.bodyStrong, color: colors.warning },
  body: { ...typography.body, color: colors.text, marginTop: spacing.xs },
  btn: { marginTop: spacing.md },
});
