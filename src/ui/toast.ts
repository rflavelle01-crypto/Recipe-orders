import { create } from 'zustand';

import { track } from '@/analytics';

type ToastState = {
  text: string;
  undo: (() => void) | null;
  show(text: string, undo?: () => void): void;
  runUndo(): void;
  clear(): void;
};

let timer: ReturnType<typeof setTimeout> | null = null;

/** Toasts last 2.8 s, or 5 s with Undo (prototype). */
export const TOAST_MS = 2800;
export const TOAST_UNDO_MS = 5000;

export const useToast = create<ToastState>((set, get) => ({
  text: '',
  undo: null,
  show(text, undo) {
    if (timer) clearTimeout(timer);
    set({ text, undo: undo ?? null });
    timer = setTimeout(() => get().clear(), undo ? TOAST_UNDO_MS : TOAST_MS);
  },
  runUndo() {
    const fn = get().undo;
    if (!fn) return;
    get().clear();
    fn();
    track('undo_used');
  },
  clear() {
    if (timer) clearTimeout(timer);
    timer = null;
    set({ text: '', undo: null });
  },
}));

export const showToast = (text: string, undo?: () => void) => useToast.getState().show(text, undo);
