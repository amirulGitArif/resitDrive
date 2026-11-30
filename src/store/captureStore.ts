import { create } from 'zustand';

/** One photo captured/imported in the current session, not yet saved as a receipt. */
export interface CaptureItem {
  id: string;
  /** Absolute path of the current staged JPEG (changes after each edit). */
  path: string;
  width: number;
  height: number;
  revision: number;
}

interface CaptureState {
  items: CaptureItem[];
  addItem: (item: CaptureItem) => void;
  updateItem: (id: string, patch: Partial<CaptureItem>) => void;
  removeItem: (id: string) => void;
  clear: () => void;
}

export const useCaptureStore = create<CaptureState>(set => ({
  items: [],
  addItem: item => set(s => ({ items: [...s.items, item] })),
  updateItem: (id, patch) =>
    set(s => ({ items: s.items.map(i => (i.id === id ? { ...i, ...patch } : i)) })),
  removeItem: id => set(s => ({ items: s.items.filter(i => i.id !== id) })),
  clear: () => set({ items: [] }),
}));
