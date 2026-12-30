import { create } from 'zustand';

import { track } from '@/analytics';

type ToastState = {
  text: string;
  undo: (() => void) | null;
  show(text: string, undo?: () => void): void;
  runUndo(): void;
  clear(): void;
  /** On changing screen (agreed): a message about the last one goes. One just shown, as the screen changed, stays. */
  left(): void;
};

/** A message this fresh came with the change of screen. */
export const TOAST_FRESH_MS = 700;

let shownAt = 0;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Toasts last 2.8 s, or 5 s with Undo (prototype). */
export const TOAST_MS = 2800;
export const TOAST_UNDO_MS = 5000;

export const useToast = create<ToastState>((set, get) => ({
  text: '',
  undo: null,
  show(text, undo) {
    if (timer) clearTimeout(timer);
    shownAt = Date.now();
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
  left() {
    if (Date.now() - shownAt > TOAST_FRESH_MS) get().clear();
  },
  clear() {
    if (timer) clearTimeout(timer);
    timer = null;
    set({ text: '', undo: null });
  },
}));

export const showToast = (text: string, undo?: () => void) => useToast.getState().show(text, undo);
