/** Looking for dinner ideas on other sites (agreed): the words to search for, and where. */
export type IdeaSite = 'google' | 'bbc_good_food';

export const SOMETHING_NEW = 'easy weeknight dinners';

/** What to put in the search box: what was typed, or the two foods there's most of at home. */
export const ideaTerm = (wish: string, have: readonly string[]) => wish.trim() || have.slice(0, 2).map((h) => h.toLowerCase()).join(' ');

/** The site's results for it. An empty box looks for something new. */
export function ideaUrl(site: IdeaSite, term: string): string {
  const t = term.trim() || SOMETHING_NEW;
  return site === 'google' ? `https://www.google.com/search?q=${encodeURIComponent(`${t} recipe`)}` : `https://www.bbcgoodfood.com/search?q=${encodeURIComponent(t)}`;
}
