/**
 * Dinner ideas online (agreed, milestone 14): from the meal picker, recipe pages found on the web
 * for what's at home. Choosing one imports it ("Paste a link") and, once saved, puts it on the day.
 */
import { router } from 'expo-router';
import { create } from 'zustand';

import { track } from '@/analytics';
import { backend } from '@/data';
import { IdeasError, type Idea, type IdeasFailure } from '@/data/backend';
import { useRecipes, type ReturnTo } from '@/recipes/store';

export const IDEAS_FAILED: Record<IdeasFailure, string> = {
  nothing_found: 'No ideas found this time. Try again, or type what you fancy first.',
  timeout: 'That took too long. Try again.',
  not_set_up: 'Online ideas aren’t set up: the Claude API key is missing or not accepted.',
  no_credit: 'Online ideas are paused: the Claude account is out of credit.',
  search_off: 'Online ideas need web search turned on in the Claude Console.',
  busy: 'Busy just now. Try again in a minute.',
  unknown: 'We couldn’t look for ideas. Check your connection and try again.',
};

type State = {
  visible: boolean;
  status: 'searching' | 'ready' | 'error';
  ideas: Idea[];
  error: string;
  /** The day the ideas are for. */
  rt: ReturnTo | null;
  dayName: string;
  have: string[];
  wish: string;
};

type Actions = {
  /** Opens the sheet and searches for ideas using `have` (ingredient names) and an optional wish. */
  open(rt: ReturnTo, dayName: string, have: string[], wish: string): Promise<void>;
  retry(): Promise<void>;
  choose(idea: Idea): void;
  close(): void;
  reset(): void;
};

/** Asked for when nothing's typed and nothing at home is spare: a search needs something to go on. */
export const ANYTHING = 'popular weeknight dinners';

const initial: State = { visible: false, status: 'searching', ideas: [], error: '', rt: null, dayName: '', have: [], wish: '' };
let run = 0;

export const useIdeas = create<State & Actions>((set, get) => {
  const search = async () => {
    const mine = ++run;
    const { have, wish } = get();
    set({ status: 'searching', ideas: [], error: '' });
    track('ideas_searched', { have: have.length, wish: !!wish });
    try {
      const ideas = await backend().findIdeas(have, wish || (have.length ? '' : ANYTHING));
      if (mine !== run) return;
      set({ status: 'ready', ideas });
      track('ideas_shown', { count: ideas.length });
    } catch (e) {
      if (mine !== run) return;
      const reason: IdeasFailure = e instanceof IdeasError ? e.reason : 'unknown';
      set({ status: 'error', error: IDEAS_FAILED[reason] });
      track('ideas_failed', { reason });
    }
  };

  return {
    ...initial,
    async open(rt, dayName, have, wish) {
      set({ ...initial, visible: true, rt, dayName, have, wish });
      await search();
    },
    retry: search,
    choose(idea) {
      const rt = get().rt;
      if (!rt) return;
      track('idea_chosen', { position: get().ideas.indexOf(idea) });
      run++;
      set({ ...initial });
      router.navigate('/recipes');
      void useRecipes.getState().importIdea(idea.url, rt);
    },
    close() {
      run++;
      set({ ...initial });
    },
    reset() {
      run++;
      set({ ...initial });
    },
  };
});
