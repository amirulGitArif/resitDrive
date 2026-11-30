import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { isGoogleConfigured } from '../../../app/config/google';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { Logo } from '../../../components/Logo';
import { Screen } from '../../../components/Screen';
import { useAuthStore } from '../../../store/authStore';
import { colors, spacing, typography } from '../../../theme';

const POINTS = [
  'Snap receipts with your camera, even offline.',
  'Files are saved to a resitDrive folder in YOUR Google Drive.',
  'We only ask for access to files this app creates (drive.file).',
  'Organised by tax year and category, ready for LHDN.',
];

export function WelcomeScreen() {
  const signIn = useAuthStore(s => s.signIn);
  const setStatus = useAuthStore(s => s.setStatus);
  const isBusy = useAuthStore(s => s.isBusy);
  const authError = useAuthStore(s => s.authError);
  const notice = useAuthStore(s => s.notice);
  const configured = isGoogleConfigured();

  return (
    <Screen contentStyle={styles.content}>
      <View style={styles.hero}>
        <Logo size={40} />
        <Text style={styles.headline}>Keep every receipt for tax time</Text>
      </View>

      <Card style={styles.card}>
        {POINTS.map(p => (
          <View key={p} style={styles.pointRow}>
            <Text style={styles.dot}>•</Text>
            <Text style={styles.point}>{p}</Text>
          </View>
        ))}
      </Card>

      {notice ? (
        <Card style={styles.noticeCard}>
          <Text style={styles.noticeText}>{notice}</Text>
        </Card>
      ) : null}

      {!configured ? (
        <Card style={styles.errorCard}>
          <Text style={styles.errorText}>
            Google client IDs are not configured yet. Follow docs/GOOGLE_SETUP.md, then rebuild.
          </Text>
        </Card>
      ) : null}

      {authError ? (
        <Card style={styles.errorCard}>
          <Text style={styles.errorText}>{authError}</Text>
        </Card>
      ) : null}

      <Button
        title="Sign in with Google"
        onPress={signIn}
        loading={isBusy}
        disabled={!configured}
      />

      {__DEV__ ? (
        <Button
          title="Skip (dev preview, no Google)"
          variant="ghost"
          onPress={() => setStatus('signedIn')}
          style={styles.skip}
        />
      ) : null}

      <Text style={styles.note}>
        resitDrive is a receipt organiser, not a tax calculator. Eligibility for tax relief
        depends on the Year of Assessment — check LHDN for current rules.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: spacing.xxl },
  hero: { alignItems: 'center', marginVertical: spacing.xl, gap: spacing.md },
  headline: { ...typography.heading, color: colors.text, textAlign: 'center' },
  card: { marginBottom: spacing.xl, gap: spacing.md },
  noticeCard: { marginBottom: spacing.lg, backgroundColor: colors.primaryLight, borderColor: colors.primaryLight },
  noticeText: { ...typography.body, color: colors.text },
  errorCard: { marginBottom: spacing.lg, backgroundColor: colors.dangerLight, borderColor: colors.dangerLight },
  errorText: { ...typography.body, color: colors.danger },
  pointRow: { flexDirection: 'row', gap: spacing.sm },
  dot: { ...typography.body, color: colors.primary },
  point: { ...typography.body, color: colors.text, flex: 1 },
  skip: { marginTop: spacing.sm },
  note: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
});
