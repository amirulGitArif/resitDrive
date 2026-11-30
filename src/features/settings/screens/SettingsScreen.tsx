import React, { useState } from 'react';
import { Alert, Linking, StyleSheet, Text, View } from 'react-native';
import { APP_NAME, APP_VERSION, DRIVE_ROOT_FOLDER_NAME } from '../../../app/config/constants';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { Screen } from '../../../components/Screen';
import { getSchemaVersion } from '../../../database/migrations';
import { ReceiptRepository } from '../../../database/repositories';
import { useFocusData } from '../../../hooks/useFocusData';
import { useAuthStore } from '../../../store/authStore';
import { colors, radius, spacing, typography } from '../../../theme';
import { toISODate } from '../../../utils/date';
import { errorMessage } from '../../../utils/format';
import { driveErrorMessage } from '../../drive/types';
import { uploadSampleImage } from '../../drive/upload/sampleUpload';

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

type TestState =
  | { state: 'idle' }
  | { state: 'running' }
  | { state: 'ok'; message: string; link: string | null }
  | { state: 'error'; message: string };

const STATUS_LABEL = {
  unknown: { text: 'Checking…', bg: colors.border, fg: colors.textSecondary },
  signedOut: { text: 'Not connected', bg: colors.border, fg: colors.textSecondary },
  signedIn: { text: 'Connected', bg: colors.successLight, fg: colors.success },
  reauthRequired: { text: 'Reconnect needed', bg: colors.warningLight, fg: colors.warning },
} as const;

export function SettingsScreen() {
  const status = useAuthStore(s => s.status);
  const account = useAuthStore(s => s.account);
  const isBusy = useAuthStore(s => s.isBusy);
  const authError = useAuthStore(s => s.authError);
  const signIn = useAuthStore(s => s.signIn);
  const disconnect = useAuthStore(s => s.disconnect);
  const setStatus = useAuthStore(s => s.setStatus);
  const [test, setTest] = useState<TestState>({ state: 'idle' });

  const { data, reload } = useFocusData(async () => {
    const [schema, stats] = await Promise.all([
      getSchemaVersion(),
      ReceiptRepository.getStats(new Date().getFullYear()),
    ]);
    return { schema, stats };
  });

  const badge = STATUS_LABEL[status];

  const confirmDisconnect = () => {
    Alert.alert(
      'Disconnect Google account?',
      'Receipts already in your Google Drive and on this phone will NOT be deleted. Uploads will stop until you reconnect.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disconnect', style: 'destructive', onPress: () => disconnect() },
      ],
    );
  };

  const runDriveTest = async () => {
    setTest({ state: 'running' });
    try {
      const r = await uploadSampleImage();
      setTest({
        state: 'ok',
        link: r.webViewLink,
        message: `Folders ready at ${r.path}/. Test file ${r.fileName} ${
          r.existed ? 'was already there' : 'uploaded'
        }.`,
      });
    } catch (e) {
      setTest({ state: 'error', message: driveErrorMessage(e) });
    }
  };

  const addSample = async () => {
    try {
      await ReceiptRepository.create({
        merchantName: 'KPJ Healthcare',
        receiptDate: toISODate(),
        amount: 250,
        categoryId: 'medical',
        localImagePath: 'sample://none',
      });
      await reload();
    } catch (e) {
      Alert.alert('Could not add sample', errorMessage(e));
    }
  };

  const clearSamples = async () => {
    try {
      await ReceiptRepository.hardDeleteSamples();
      await reload();
    } catch (e) {
      Alert.alert('Could not clear samples', errorMessage(e));
    }
  };

  return (
    <Screen title="Settings">
      <Text style={styles.section}>Google account</Text>
      <Card style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.label}>Status</Text>
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.text}</Text>
          </View>
        </View>
        <Row label="Account" value={account?.email ?? 'Not connected'} />
        <Row label="Drive folder" value={`${DRIVE_ROOT_FOLDER_NAME}/`} />
        <Row label="Permission" value="Files created by resitDrive only" />
      </Card>

      {authError ? (
        <Card style={[styles.card, styles.errorCard]}>
          <Text style={styles.errorText}>{authError}</Text>
        </Card>
      ) : null}

      {status === 'signedOut' || status === 'reauthRequired' || !account ? (
        <Button
          title={status === 'reauthRequired' ? 'Reconnect Google Drive' : 'Connect Google account'}
          onPress={signIn}
          loading={isBusy}
          style={styles.gap}
        />
      ) : null}
      {status !== 'signedOut' && account ? (
        <Button
          title="Disconnect Google account"
          variant="danger"
          onPress={confirmDisconnect}
          loading={isBusy}
          style={styles.gap}
        />
      ) : null}

      {status === 'signedIn' || status === 'reauthRequired' ? (
        <>
          <Text style={styles.section}>Google Drive test</Text>
          <Card style={styles.card}>
            <Text style={styles.hint}>
              Creates {DRIVE_ROOT_FOLDER_NAME}/{new Date().getFullYear()}/Other/ in your Drive and
              uploads one small test image. Safe to run again; nothing is duplicated or deleted.
            </Text>
            {test.state === 'ok' ? <Text style={styles.okText}>{test.message}</Text> : null}
            {test.state === 'error' ? <Text style={styles.errorText}>{test.message}</Text> : null}
          </Card>
          <Button
            title="Test Google Drive connection"
            variant="secondary"
            onPress={runDriveTest}
            loading={test.state === 'running'}
            style={styles.gap}
          />
          {test.state === 'ok' && test.link ? (
            <Button
              title="Open test file in Drive"
              variant="ghost"
              onPress={() => Linking.openURL(test.link as string)}
            />
          ) : null}
        </>
      ) : null}

      <Text style={styles.section}>Storage & sync</Text>
      <Card style={styles.card}>
        <Row label="Receipts (this tax year)" value={String(data?.stats.totalCount ?? '–')} />
        <Row label="Pending uploads" value={String(data?.stats.pendingCount ?? '–')} />
        <Row label="Failed uploads" value={String(data?.stats.failedCount ?? '–')} />
        <Row label="Database schema" value={data ? `v${data.schema}` : '–'} />
      </Card>

      <Text style={styles.section}>About</Text>
      <Card style={styles.card}>
        <Row label="App" value={APP_NAME} />
        <Row label="Version" value={APP_VERSION} />
        <Row label="Privacy policy" value="Coming soon" />
      </Card>

      {__DEV__ ? (
        <>
          <Text style={styles.section}>Developer tools</Text>
          <Button title="Add sample receipt" variant="secondary" onPress={addSample} />
          <Button
            title="Clear sample receipts"
            variant="ghost"
            onPress={clearSamples}
            style={styles.gap}
          />
          <Button
            title="Back to Welcome (dev, no disconnect)"
            variant="ghost"
            onPress={() => setStatus('signedOut')}
          />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    ...typography.caption,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  card: { gap: spacing.md },
  errorCard: { backgroundColor: colors.dangerLight, borderColor: colors.dangerLight, marginTop: spacing.md },
  gap: { marginTop: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  label: { ...typography.body, color: colors.textSecondary },
  value: { ...typography.bodyStrong, color: colors.text, flexShrink: 1, textAlign: 'right' },
  hint: { ...typography.body, color: colors.textSecondary },
  okText: { ...typography.body, color: colors.success },
  errorText: { ...typography.body, color: colors.danger },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill },
  badgeText: { ...typography.caption },
});
