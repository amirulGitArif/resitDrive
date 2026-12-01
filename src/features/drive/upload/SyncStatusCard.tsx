import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { UploadQueueRepository } from '../../../database/repositories';
import { useFocusData } from '../../../hooks/useFocusData';
import { useAuthStore } from '../../../store/authStore';
import { useSyncStore } from '../../../store/syncStore';
import { colors, spacing, typography } from '../../../theme';
import { syncManager } from './syncManager';
import { uploadFailureMessage } from './uploadErrors';

type Tone = 'info' | 'warning' | 'danger';

const TONES: Record<Tone, { bg: string; fg: string }> = {
  info: { bg: colors.primaryLight, fg: colors.primary },
  warning: { bg: colors.warningLight, fg: colors.warning },
  danger: { bg: colors.dangerLight, fg: colors.danger },
};

/** Home-screen summary of Google Drive upload state. Hidden when everything is synced. */
export function SyncStatusCard() {
  const version = useSyncStore(s => s.version);
  const isOnline = useSyncStore(s => s.isOnline);
  const activeId = useSyncStore(s => s.activeReceiptId);
  const progress = useSyncStore(s => s.progress);
  const authStatus = useAuthStore(s => s.status);
  const { data } = useFocusData(() => UploadQueueRepository.getSummary(), version);

  if (!data) {
    return null;
  }
  const waiting = data.pending + data.uploading;
  if (waiting === 0 && data.failed === 0) {
    return null;
  }

  let tone: Tone = 'info';
  let title = '';
  let body: string | null = null;
  let action: { label: string; run: () => void } | null = null;

  if (activeId) {
    title = `Uploading to Google Drive… ${Math.round(progress * 100)}%`;
    body = waiting > 1 ? `${waiting - 1} more waiting` : null;
  } else if (data.failed > 0) {
    tone = 'danger';
    title = `${data.failed} upload${data.failed === 1 ? '' : 's'} failed`;
    body = uploadFailureMessage(data.lastFailureCode);
    action = { label: 'Retry failed uploads', run: () => syncManager.retryAllFailed() };
  } else if (authStatus === 'reauthRequired') {
    return null; // the "Reconnect" banner already explains and offers the fix
  } else if (!isOnline) {
    tone = 'warning';
    title = 'Waiting for connection';
    body = `${waiting} receipt${waiting === 1 ? '' : 's'} will upload automatically when you are back online.`;
  } else {
    title = `${waiting} receipt${waiting === 1 ? '' : 's'} waiting to upload`;
    action = { label: 'Sync now', run: () => syncManager.syncNow() };
  }

  const palette = TONES[tone];
  return (
    <Card style={[styles.card, { backgroundColor: palette.bg, borderColor: palette.bg }]}>
      <Text style={[styles.title, { color: palette.fg }]}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {action ? (
        <Button title={action.label} variant="secondary" onPress={action.run} style={styles.btn} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.lg },
  title: { ...typography.bodyStrong },
  body: { ...typography.body, color: colors.text, marginTop: spacing.xs },
  btn: { marginTop: spacing.md },
});
