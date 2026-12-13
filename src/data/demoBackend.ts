import AsyncStorage from '@react-native-async-storage/async-storage';

import { cleanSteps, type Draft, type Recipe } from '@/domain';
import { CAT, MEALS } from '@/domain/seed/prototype';

import type { Backend } from './backend';

/** Preview mode: the prototype's sample recipes, kept on this device. */
const KEY = 'preview-recipes-v1';

async function read(): Promise<Recipe[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Recipe[];
  } catch {
    // Storage can be unavailable (e.g. a sandboxed frame): fall back to the samples.
  }
  return MEALS.map((m) => ({ ...m, ings: m.ings.map((i) => ({ ...i })), steps: [...m.steps] }));
}

async function write(recipes: Recipe[]) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(recipes));
  } catch {
    // Keep working in memory.
  }
}

let cache: Recipe[] | null = null;

export const demoBackend: Backend = {
  async loadKitchen() {
    cache ??= await read();
    return { cat: CAT, recipes: cache };
  },
  async saveRecipe(draft: Draft) {
    cache ??= await read();
    const id = draft.id ?? `r${Date.now().toString(36)}`;
    const saved: Recipe = { ...draft, id, name: draft.name.trim(), steps: cleanSteps(draft.steps) };
    cache = draft.id ? cache.map((r) => (r.id === id ? saved : r)) : [...cache, saved];
    await write(cache);
    return saved;
  },
};

/** For tests: forget the in-memory copy. */
export function resetDemoBackend() {
  cache = null;
}
