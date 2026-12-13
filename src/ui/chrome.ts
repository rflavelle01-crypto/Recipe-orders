import { create } from 'zustand';

/** Whether the focused screen shows an action bar (the toast sits above it). */
export const useChrome = create<{ actionBar: boolean; setActionBar(v: boolean): void }>((set) => ({
  actionBar: false,
  setActionBar: (actionBar) => set({ actionBar }),
}));

/** Action bar height: 10 + 52 + 10 padding/button + 1 border. */
export const ACTION_BAR_HEIGHT = 73;
