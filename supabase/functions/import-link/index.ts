// "Paste a link" (spec section 8): fetch the page server-side and read its schema.org Recipe.
// POST { url } → { recipe } or { error }. Needs a signed-in user (the gateway checks the JWT).
import { cors, fail, json, ok } from '../_shared/http.ts';
import { fetchableUrl, recipeFromHtml } from '../_shared/recipe-source.ts';

const TIMEOUT_MS = 12_000;
const MAX_BYTES = 3_000_000;
const MAX_REDIRECTS = 5;
// Local development only: hosts allowed even though they're private (e.g. a fixture server).
const ALLOW = new Set((Deno.env.get('IMPORT_ALLOW_HOSTS') ?? '').split(',').map((h) => h.trim()).filter(Boolean));

class Timeout extends Error {}

/** Refuses names that resolve to private addresses, where the runtime lets us look them up. */
async function resolvesPublic(host: string): Promise<boolean> {
  if (ALLOW.has(host)) return true;
  try {
    const records = [...(await Deno.resolveDns(host, 'A').catch(() => [])), ...(await Deno.resolveDns(host, 'AAAA').catch(() => []))];
    return records.every((ip) => fetchableUrl(`http://${ip.includes(':') ? `[${ip}]` : ip}/`) !== null);
  } catch {
    return true;
  }
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(Math.min(size, MAX_BYTES));
  let at = 0;
  for (const c of chunks) {
    all.set(c.subarray(0, all.length - at), at);
    at += c.length;
    if (at >= all.length) break;
  }
  return new TextDecoder().decode(all);
}

/** Follows redirects by hand so every hop is checked. */
async function fetchPage(start: URL, signal: AbortSignal): Promise<{ html: string; url: string } | null> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!ALLOW.has(url.hostname) && !(await resolvesPublic(url.hostname))) return null;
    const res = await fetch(url, {
      redirect: 'manual',
      signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; MealPlannerRecipeImport/1.0)', Accept: 'text/html,application/xhtml+xml' },
    });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      await res.body?.cancel();
      if (!next) return null;
      const u = new URL(next, url);
      const checked = ALLOW.has(u.hostname) ? u : fetchableUrl(u.href);
      if (!checked) return null;
      url = checked;
      continue;
    }
    if (!res.ok) {
      await res.body?.cancel();
      return null;
    }
    return { html: await readCapped(res), url: url.href };
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'unknown' }, 405);
  let raw: unknown;
  try {
    raw = (await req.json())?.url;
  } catch {
    return fail('invalid_url');
  }
  if (typeof raw !== 'string') return fail('invalid_url');
  let url: URL | null = null;
  try {
    const u = new URL(raw.trim());
    url = ALLOW.has(u.hostname) ? u : fetchableUrl(raw);
  } catch {
    url = null;
  }
  if (!url) return fail('invalid_url');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Timeout()), TIMEOUT_MS);
  try {
    const page = await fetchPage(url, controller.signal);
    if (!page) return fail('fetch_failed');
    const recipe = recipeFromHtml(page.html, page.url);
    return recipe ? ok(recipe) : fail('no_recipe_found');
  } catch (e) {
    return fail(controller.signal.aborted ? 'timeout' : e instanceof TypeError ? 'fetch_failed' : 'unknown');
  } finally {
    clearTimeout(timer);
  }
});
