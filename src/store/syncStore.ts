import { create } from 'zustand';

interface SyncState {
  version: number;
  isOnline: boolean;
  activeReceiptId: string | null;
  progress: number;
  setOnline: (isOnline: boolean) => void;
  setProgress: (progress: number) => void;
  begin: (receiptId: string) => void;
  end: () => void;
  bump: () => void;
}

export const useSyncStore = create<SyncState>(set => ({
  version: 0,
  isOnline: true,
  activeReceiptId: null,
  progress: 0,
  setOnline: isOnline => set({ isOnline }),
  setProgress: progress => set({ progress: Math.max(0, Math.min(1, progress)) }),
  begin: activeReceiptId => set({ activeReceiptId, progress: 0 }),
  end: () => set({ activeReceiptId: null, progress: 0 }),
  bump: () => set(state => ({ version: state.version + 1 })),
}));
