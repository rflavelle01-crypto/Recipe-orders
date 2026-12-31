/**
 * Dinner ideas online (agreed, milestone 14): from the meal picker, recipe pages found on the web
 * for what's at home. Choosing one imports it ("Paste a link") and, once saved, puts it on the day.
 */
import { router } from 'expo-router';
import { Linking } from 'react-native';
import { create } from 'zustand';

import { track } from '@/analytics';
import type { IdeasKind } from '@/analytics/events';
import { backend } from '@/data';
import { IdeasError, type Idea, type IdeasFailure } from '@/data/backend';
import { ideaTerm, ideaUrl, type IdeaSite } from '@/domain';
import { useRecipes, type ReturnTo } from '@/recipes/store';
import { showToast } from '@/ui/toast';

import { onlineIdeas } from './ready';

export const IDEAS_FAILED: Record<IdeasFailure, string> = {
  nothing_found: 'No ideas found this time. Try again, or type what you fancy first.',
  timeout: 'That took too long. Try again.',
  not_set_up: 'Online ideas aren’t set up: the Claude API key is missing or not accepted.',
  no_credit: 'Online ideas are paused: the Claude account is out of credit.',
  search_off: 'Online ideas need web search turned on in the Claude Console.',
  daily_limit: 'You’ve used today’s 10 searches. Try again tomorrow.',
  busy: 'Busy just now. Try again in a minute.',
  unknown: 'We couldn’t look for ideas. Try again.',
};

type State = {
  visible: boolean;
  /** links: recipe sites to look on. choose: like a dinner, or something new. */
  status: 'links' | 'choose' | 'searching' | 'ready' | 'error';
  ideas: Idea[];
  error: string;
  /** The day the ideas are for. */
  rt: ReturnTo | null;
  dayName: string;
  have: string[];
  wish: string;
  /** What's searched for, in words, above the ideas. */
  about: string;
  /** Whether it started by choosing, so another choice can be offered. */
  asked: boolean;
  /** What to search other sites for. */
  term: string;
  /** Whether you've asked for online ideas, and whether that's being sent. */
  requested: boolean;
  requesting: boolean;
  /** It didn't send. */
  requestFailed: boolean;
};

type Actions = {
  /** Opens the sheet to choose what to look for (agreed): like a dinner, or something new. */
  ask(rt: ReturnTo, dayName: string, have: string[]): void;
  /** Searches for what was chosen. */
  look(kind: 'like' | 'new', wish: string, about: string): Promise<void>;
  /** Back to the choice. */
  again(): void;
  /** Opens the sheet and searches for ideas using `have` (ingredient names) and an optional wish. */
  open(rt: ReturnTo, dayName: string, have: string[], wish: string): Promise<void>;
  retry(): Promise<void>;
  setTerm(term: string): void;
  /** Opens a site's results in a new tab. */
  visit(site: IdeaSite): void;
  /** On to "Import from a link", for the same day. */
  pasteLink(): Promise<void>;
  /** Asks for online ideas, which are coming soon. */
  request(): Promise<void>;
  choose(idea: Idea): void;
  close(): void;
  reset(): void;
};

/** Asked for when nothing's typed and nothing at home is spare: a search needs something to go on. */
export const ANYTHING = 'popular weeknight dinners';

const initial: State = { visible: false, status: 'searching', ideas: [], error: '', rt: null, dayName: '', have: [], wish: '', about: '', asked: false, term: '', requested: false, requesting: false, requestFailed: false };
let run = 0;

export const useIdeas = create<State & Actions>((set, get) => {
  const search = async (kind: IdeasKind = 'again') => {
    const mine = ++run;
    const { have, wish } = get();
    set({ status: 'searching', ideas: [], error: '' });
    track('ideas_searched', { have: have.length, wish: !!wish, kind });
    try {
      const ideas = await backend().findIdeas(have, wish || (have.length ? '' : ANYTHING));
      if (mine !== run) return;
      set({ status: 'ready', ideas });
      track('ideas_shown', { count: ideas.length });
    } catch (e) {
      if (mine !== run) return;
      const reason: IdeasFailure = e instanceof IdeasError ? e.reason : 'unknown';
      const code = e instanceof IdeasError ? e.code : undefined;
      set({ status: 'error', error: reason === 'unknown' && code ? `${IDEAS_FAILED.unknown} (Error ${code})` : IDEAS_FAILED[reason] });
      track('ideas_failed', { reason });
    }
  };

  /** Other sites to look on, while online ideas are coming soon (agreed). */
  const links = (rt: ReturnTo, dayName: string, have: string[], wish: string) => {
    const mine = ++run;
    set({ ...initial, visible: true, status: 'links', rt, dayName, have, wish, term: ideaTerm(wish, have) });
    track('ideas_opened');
    backend()
      .requestedFeatures()
      .then((f) => mine === run && f.includes('online_ideas') && set({ requested: true }))
      // Not knowing only means it can be asked for again.
      .catch(() => undefined);
  };

  return {
    ...initial,
    async open(rt, dayName, have, wish) {
      if (!onlineIdeas.ready) return links(rt, dayName, have, wish);
      set({ ...initial, visible: true, rt, dayName, have, wish });
      await search(wish ? 'typed' : 'stock');
    },
    ask(rt, dayName, have) {
      if (!onlineIdeas.ready) return links(rt, dayName, have, '');
      run++;
      set({ ...initial, visible: true, status: 'choose', asked: true, rt, dayName, have });
      track('ideas_opened');
    },
    async look(kind, wish, about) {
      set({ wish, about });
      await search(kind);
    },
    again() {
      run++;
      set({ status: 'choose', ideas: [], error: '' });
    },
    retry: () => search(),
    setTerm: (term) => set({ term }),
    visit(site) {
      track('ideas_site_opened', { site });
      Linking.openURL(ideaUrl(site, get().term)).catch(() => showToast('That didn’t open. Try again.'));
    },
    async pasteLink() {
      const rt = get().rt;
      if (!rt) return;
      run++;
      set({ ...initial });
      router.navigate('/recipes');
      await useRecipes.getState().openLinkFor(rt);
    },
    async request() {
      if (get().requesting || get().requested) return;
      const mine = run;
      set({ requesting: true, requestFailed: false });
      try {
        await backend().requestFeature('online_ideas');
        track('feature_requested', { feature: 'online_ideas' });
        if (mine === run) set({ requested: true });
      } catch {
        if (mine === run) set({ requestFailed: true });
      }
      if (mine === run) set({ requesting: false });
    },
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
