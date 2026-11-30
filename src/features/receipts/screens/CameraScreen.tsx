import { NavigationProp, useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, BackHandler, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, useCameraDevice, useCameraPermission, usePhotoOutput } from 'react-native-vision-camera';
import type { RootStackParamList } from '../../../app/navigation/types';
import { Button } from '../../../components/Button';
import { Icon } from '../../../components/Icon';
import { useCaptureStore } from '../../../store/captureStore';
import { colors, spacing, typography } from '../../../theme';
import { stageFromFile, stageImage } from '../capture/captureService';
import { clearStaging, deleteFileQuiet } from '../capture/receiptFiles';

type FlashMode = 'off' | 'auto' | 'on';
const NEXT_FLASH: Record<FlashMode, FlashMode> = { off: 'auto', auto: 'on', on: 'off' };
const FLASH_LABEL: Record<FlashMode, string> = { off: 'Flash off', auto: 'Flash auto', on: 'Flash on' };

export function CameraScreen() {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const items = useCaptureStore(s => s.items);
  const addItem = useCaptureStore(s => s.addItem);
  const clear = useCaptureStore(s => s.clear);

  const device = useCameraDevice('back');
  const { hasPermission, requestPermission } = useCameraPermission();
  const photoOutput = usePhotoOutput({ qualityPrioritization: 'balanced' });

  const [asked, setAsked] = useState(false);
  const [flash, setFlash] = useState<FlashMode>('off');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // No active session => any staged files are leftovers from an interrupted run.
  useEffect(() => {
    if (useCaptureStore.getState().items.length === 0) {
      clearStaging();
    }
  }, []);

  useEffect(() => {
    if (!hasPermission && !asked) {
      setAsked(true);
      requestPermission();
    }
  }, [hasPermission, asked, requestPermission]);

  const discardAndClose = useCallback(async () => {
    const current = useCaptureStore.getState().items;
    clear();
    await Promise.all(current.map(i => deleteFileQuiet(i.path)));
    navigation.goBack();
  }, [clear, navigation]);

  const onClose = useCallback(() => {
    if (useCaptureStore.getState().items.length === 0) {
      navigation.goBack();
      return;
    }
    Alert.alert('Discard photos?', 'Photos you have not saved as receipts will be deleted.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: discardAndClose },
    ]);
  }, [discardAndClose, navigation]);

  // Android hardware back follows the same rule as the close button.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        onClose();
        return true;
      });
      return () => sub.remove();
    }, [onClose]),
  );

  const onShutter = async () => {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const photo = await photoOutput.capturePhoto(
        { flashMode: device?.hasFlash ? flash : 'off' },
        {},
      );
      try {
        const image = await photo.toImageAsync();
        addItem(await stageImage(image));
      } finally {
        photo.dispose();
      }
    } catch {
      setError('Could not capture the photo. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const onGallery = async () => {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await launchImageLibrary({ mediaType: 'photo', selectionLimit: 0 });
      if (result.didCancel) {
        return;
      }
      if (result.errorCode) {
        setError('Could not open your photo library.');
        return;
      }
      for (const asset of result.assets ?? []) {
        if (asset.uri) {
          addItem(await stageFromFile(asset.uri));
        }
      }
    } catch {
      setError('Could not import that photo.');
    } finally {
      setBusy(false);
    }
  };

  const onDone = () => {
    if (items.length > 0) {
      navigation.navigate('Review', { itemId: items[0].id });
    }
  };

  if (!hasPermission) {
    return (
      <View style={[styles.root, styles.center, { paddingTop: insets.top }]}>
        <Text style={styles.title}>Camera access needed</Text>
        <Text style={styles.body}>
          resitDrive uses the camera only to photograph your receipts. You can also import photos from your gallery.
        </Text>
        <Button title="Allow camera" onPress={() => requestPermission()} style={styles.btn} />
        <Button title="Open Settings" variant="secondary" onPress={() => Linking.openSettings()} style={styles.btn} />
        <Button title="Import from gallery" variant="ghost" onPress={onGallery} loading={busy} style={styles.btn} />
        {items.length > 0 ? <Button title={`Continue (${items.length})`} onPress={onDone} style={styles.btn} /> : null}
        <Button title="Close" variant="ghost" onPress={onClose} style={styles.btn} />
      </View>
    );
  }

  if (device == null) {
    return (
      <View style={[styles.root, styles.center]}>
        <Text style={styles.title}>No camera found</Text>
        <Text style={styles.body}>You can still import receipt photos from your gallery.</Text>
        <Button title="Import from gallery" onPress={onGallery} loading={busy} style={styles.btn} />
        <Button title="Close" variant="ghost" onPress={onClose} style={styles.btn} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Camera style={StyleSheet.absoluteFill} device={device} isActive={isFocused} outputs={[photoOutput]} />

      <View style={[styles.top, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable onPress={onClose} style={styles.round} accessibilityRole="button" accessibilityLabel="Close camera">
          <Text style={styles.close}>✕</Text>
        </Pressable>
        {device.hasFlash ? (
          <Pressable
            onPress={() => setFlash(f => NEXT_FLASH[f])}
            style={styles.flash}
            accessibilityRole="button"
            accessibilityLabel={FLASH_LABEL[flash]}>
            <Text style={styles.flashText}>⚡ {flash.toUpperCase()}</Text>
          </Pressable>
        ) : (
          <View />
        )}
      </View>

      {error ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Pressable onPress={onGallery} disabled={busy} style={styles.side} accessibilityRole="button" accessibilityLabel="Import from gallery">
          <Icon name="receipts" size={26} color={colors.textInverse} />
          <Text style={styles.sideLabel}>Gallery</Text>
        </Pressable>

        <Pressable
          onPress={onShutter}
          disabled={busy}
          style={[styles.shutterOuter, busy && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel="Take photo">
          <View style={styles.shutterInner} />
        </Pressable>

        <View style={styles.side}>
          {items.length > 0 ? (
            <Pressable onPress={onDone} style={styles.done} accessibilityRole="button" accessibilityLabel={`Done, ${items.length} captured`}>
              <Text style={styles.doneText}>Done ({items.length})</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.background },
  title: { ...typography.heading, color: colors.text, textAlign: 'center' },
  body: { ...typography.body, color: colors.textSecondary, textAlign: 'center', marginVertical: spacing.md },
  btn: { alignSelf: 'stretch', marginTop: spacing.sm },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
  },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  close: { color: '#fff', fontSize: 18 },
  flash: { paddingHorizontal: spacing.md, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  flashText: { color: '#fff', ...typography.bodyStrong },
  errorBanner: { position: 'absolute', top: 120, left: spacing.lg, right: spacing.lg, backgroundColor: colors.dangerLight, borderRadius: 12, padding: spacing.md },
  errorText: { ...typography.body, color: colors.danger, textAlign: 'center' },
  bottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  side: { width: 88, alignItems: 'center', justifyContent: 'center' },
  sideLabel: { color: '#fff', ...typography.caption, marginTop: 2 },
  shutterOuter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff' },
  done: { backgroundColor: colors.primary, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: 20 },
  doneText: { color: '#fff', ...typography.bodyStrong },
});
