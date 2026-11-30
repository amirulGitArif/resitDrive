import React, { useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { colors } from '../../../theme';

export interface DisplayRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const MIN_SIZE = 56;
const HANDLE = 44; // touch target
const DIM = 'rgba(0,0,0,0.55)';

type Kind = 'move' | 'tl' | 'tr' | 'bl' | 'br';

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

function nextRect(kind: Kind, s: DisplayRect, dx: number, dy: number, W: number, H: number): DisplayRect {
  if (kind === 'move') {
    return {
      x: clamp(s.x + dx, 0, W - s.w),
      y: clamp(s.y + dy, 0, H - s.h),
      w: s.w,
      h: s.h,
    };
  }
  let left = s.x;
  let top = s.y;
  let right = s.x + s.w;
  let bottom = s.y + s.h;
  if (kind === 'tl' || kind === 'bl') {
    left = clamp(s.x + dx, 0, right - MIN_SIZE);
  }
  if (kind === 'tr' || kind === 'br') {
    right = clamp(s.x + s.w + dx, left + MIN_SIZE, W);
  }
  if (kind === 'tl' || kind === 'tr') {
    top = clamp(s.y + dy, 0, bottom - MIN_SIZE);
  }
  if (kind === 'bl' || kind === 'br') {
    bottom = clamp(s.y + s.h + dy, top + MIN_SIZE, H);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

interface Props {
  width: number; // displayed image box
  height: number;
  rect: DisplayRect;
  onChange: (rect: DisplayRect) => void;
}

/** Draggable crop rectangle drawn over an image box. No gesture-handler dependency. */
export function CropOverlay({ width, height, rect, onChange }: Props) {
  const rectRef = useRef(rect);
  rectRef.current = rect;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const startRef = useRef(rect);

  const responders = useMemo(() => {
    const make = (kind: Kind) =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          startRef.current = rectRef.current;
        },
        onPanResponderMove: (_e, g) => {
          onChangeRef.current(nextRect(kind, startRef.current, g.dx, g.dy, width, height));
        },
      });
    return { move: make('move'), tl: make('tl'), tr: make('tr'), bl: make('bl'), br: make('br') };
  }, [width, height]);

  const { x, y, w, h } = rect;
  const corner = (kind: Exclude<Kind, 'move'>, left: number, top: number) => (
    <View
      key={kind}
      {...responders[kind].panHandlers}
      style={[styles.handleTouch, { left: left - HANDLE / 2, top: top - HANDLE / 2 }]}
      accessibilityLabel={`Crop handle ${kind}`}>
      <View style={styles.handleDot} />
    </View>
  );

  return (
    <View style={{ width, height }} pointerEvents="box-none">
      {/* dimmed outside area */}
      <View style={[styles.dim, { left: 0, top: 0, width, height: y }]} pointerEvents="none" />
      <View style={[styles.dim, { left: 0, top: y + h, width, height: height - y - h }]} pointerEvents="none" />
      <View style={[styles.dim, { left: 0, top: y, width: x, height: h }]} pointerEvents="none" />
      <View style={[styles.dim, { left: x + w, top: y, width: width - x - w, height: h }]} pointerEvents="none" />

      {/* crop area (drag to move) */}
      <View
        {...responders.move.panHandlers}
        style={[styles.box, { left: x, top: y, width: w, height: h }]}
        accessibilityLabel="Crop area"
      />

      {corner('tl', x, y)}
      {corner('tr', x + w, y)}
      {corner('bl', x, y + h)}
      {corner('br', x + w, y + h)}
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { position: 'absolute', backgroundColor: DIM },
  box: { position: 'absolute', borderWidth: 2, borderColor: colors.surface },
  handleTouch: {
    position: 'absolute',
    width: HANDLE,
    height: HANDLE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.surface,
  },
});
