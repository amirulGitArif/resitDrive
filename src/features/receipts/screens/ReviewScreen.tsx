import { NavigationProp, RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { NitroImage } from 'react-native-nitro-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../../app/navigation/types';
import { Button } from '../../../components/Button';
import { FlowHeader } from '../../../components/FlowHeader';
import { EmptyState } from '../../../components/StateViews';
import { useCaptureStore } from '../../../store/captureStore';
import { colors, spacing, typography } from '../../../theme';
import { editStagedItem } from '../capture/captureService';
import { deleteFileQuiet } from '../capture/receiptFiles';
import { CropOverlay, DisplayRect } from '../components/CropOverlay';

function ActionButton({ label, glyph, onPress, disabled }: { label: string; glyph: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[styles.action, disabled && { opacity: 0.4 }]}
      accessibilityRole="button"
      accessibilityLabel={label}>
      <Text style={styles.actionGlyph}>{glyph}</Text>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

export function ReviewScreen() {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Review'>>();
  const insets = useSafeAreaInsets();
  const items = useCaptureStore(s => s.items);
  const updateItem = useCaptureStore(s => s.updateItem);
  const removeItem = useCaptureStore(s => s.removeItem);
  const item = items.find(i => i.id === params.itemId);

  const [avail, setAvail] = useState({ w: 0, h: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cropping, setCropping] = useState(false);
  const [cropRect, setCropRect] = useState<DisplayRect>({ x: 0, y: 0, w: 0, h: 0 });

  if (!item) {
    return (
      <View style={styles.missing}>
        <EmptyState title="Photo not found" message="This photo is no longer available." actionLabel="Go back" onAction={() => navigation.goBack()} />
      </View>
    );
  }

  // Fit the image inside the available area; the crop overlay uses the same box.
  const aspect = item.width / item.height;
  const boxW = Math.max(1, Math.min(avail.w, avail.h * aspect));
  const boxH = boxW / aspect;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch {
      setError('That edit failed. Your original photo is unchanged.');
    } finally {
      setBusy(false);
    }
  };

  const rotate = (dir: 'rotateRight' | 'rotateLeft') =>
    run(async () => {
      updateItem(item.id, await editStagedItem(item, dir));
    });

  const startCrop = () => {
    const inset = 0.06;
    setCropRect({ x: boxW * inset, y: boxH * inset, w: boxW * (1 - 2 * inset), h: boxH * (1 - 2 * inset) });
    setCropping(true);
  };

  const applyCrop = () =>
    run(async () => {
      const scale = item.width / boxW;
      const edited = await editStagedItem(item, {
        crop: { x: cropRect.x * scale, y: cropRect.y * scale, width: cropRect.w * scale, height: cropRect.h * scale },
      });
      updateItem(item.id, edited);
      setCropping(false);
    });

  const retake = async () => {
    await deleteFileQuiet(item.path);
    removeItem(item.id);
    navigation.goBack(); // back to the camera
  };

  return (
    <View style={styles.root}>
      <FlowHeader
        dark
        title={cropping ? 'Crop' : 'Check receipt'}
        subtitle={items.length > 1 ? `${items.length} receipts to go` : undefined}
        onBack={cropping ? () => setCropping(false) : () => navigation.goBack()}
      />

      <View style={styles.stage} onLayout={e => setAvail({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {avail.w > 0 ? (
          <View style={{ width: boxW, height: boxH }}>
            <NitroImage key={item.path} image={{ filePath: item.path }} style={{ width: boxW, height: boxH }} />
            {cropping ? <CropOverlay width={boxW} height={boxH} rect={cropRect} onChange={setCropRect} /> : null}
          </View>
        ) : null}
        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color="#fff" size="large" />
          </View>
        ) : null}
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={[styles.bar, { paddingBottom: insets.bottom + spacing.md }]}>
        {cropping ? (
          <View style={styles.row}>
            <Button title="Cancel" variant="secondary" onPress={() => setCropping(false)} disabled={busy} style={styles.flex} />
            <Button title="Apply crop" onPress={applyCrop} loading={busy} style={styles.flex} />
          </View>
        ) : (
          <>
            <View style={styles.actions}>
              <ActionButton glyph="✕" label="Retake" onPress={retake} disabled={busy} />
              <ActionButton glyph="⟲" label="Rotate left" onPress={() => rotate('rotateLeft')} disabled={busy} />
              <ActionButton glyph="⟳" label="Rotate right" onPress={() => rotate('rotateRight')} disabled={busy} />
              <ActionButton glyph="⛶" label="Crop" onPress={startCrop} disabled={busy} />
            </View>
            <Button title="Continue" onPress={() => navigation.navigate('ReceiptForm', { itemId: item.id })} disabled={busy} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B1220' },
  missing: { flex: 1, backgroundColor: colors.background, justifyContent: 'center' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  busy: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  error: { ...typography.body, color: '#FFB4AB', textAlign: 'center', padding: spacing.sm },
  bar: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  actions: { flexDirection: 'row', justifyContent: 'space-around' },
  action: { alignItems: 'center', minWidth: 72, paddingVertical: spacing.xs },
  actionGlyph: { fontSize: 24, color: '#fff' },
  actionLabel: { ...typography.caption, color: '#C9D3E0', marginTop: 2 },
  row: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
});
