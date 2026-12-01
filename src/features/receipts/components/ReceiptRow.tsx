import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NitroImage } from 'react-native-nitro-image';
import { Card } from '../../../components/Card';
import { colors, radius, spacing, typography } from '../../../theme';
import type { Receipt } from '../../../types';
import { formatDisplayDate } from '../../../utils/date';
import { formatRM } from '../../../utils/format';
import { useSyncStore } from '../../../store/syncStore';
import { isSamplePath, resolveReceiptPath } from '../capture/receiptFiles';
import { StatusBadge } from './StatusBadge';

export function ReceiptRow({ receipt }: { receipt: Receipt }) {
  const hasImage = !isSamplePath(receipt.localImagePath);
  const livePercent = useSyncStore(st =>
    st.activeReceiptId === receipt.id ? Math.round(st.progress * 100) : null,
  );
  return (
    <Card style={styles.card}>
      <View style={styles.wrap}>
        {hasImage ? (
          <NitroImage
            image={{ filePath: resolveReceiptPath(receipt.localImagePath) }}
            style={styles.thumb}
          />
        ) : null}
        <View style={styles.body}>
          <View style={styles.top}>
            <Text style={styles.merchant} numberOfLines={1}>
              {receipt.merchantName || 'Untitled receipt'}
            </Text>
            <Text style={styles.amount}>{receipt.amount != null ? formatRM(receipt.amount) : '—'}</Text>
          </View>
          <View style={styles.bottom}>
            <Text style={styles.meta} numberOfLines={1}>
              {formatDisplayDate(receipt.receiptDate)} · {receipt.categoryName ?? receipt.categoryId}
            </Text>
            <StatusBadge
              status={receipt.uploadStatus}
              label={livePercent != null ? `Uploading ${livePercent}%` : undefined}
            />
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  thumb: { width: 44, height: 56, borderRadius: radius.sm, backgroundColor: colors.border },
  body: { flex: 1 },
  card: { padding: spacing.md, marginBottom: spacing.sm },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  merchant: { ...typography.bodyStrong, color: colors.text, flex: 1, marginRight: spacing.sm },
  amount: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textSecondary, flex: 1, marginRight: spacing.sm },
});
