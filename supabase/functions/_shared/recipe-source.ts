/**
 * Recipe import, server side (spec section 8). Pure functions with no Deno or Node APIs, so the
 * Edge Functions use them and Jest tests them.
 *
 * Both routes return a RawRecipe: what the page or photo says, before the app matches the
 * ingredients to its catalogue and turns it into an unsaved draft.
 */

export type RawIngredient = {
  /** The line as written, e.g. "2 x 400g tins chopped tomatoes". */
  text: string;
  /** From a photo, where the model has already split the line. */
  name?: string;
  quantity?: number | null;
  unit?: string | null;
};

export type RawRecipe = {
  name: string;
  /** People it serves, if the source says. */
  servings: number | null;
  /** Total time in minutes, if the source says. */
  minutes: number | null;
  ingredients: RawIngredient[];
  steps: string[];
  /** The page it came from (link imports). */
  url?: string;
};

export type ImportFailure = 'invalid_url' | 'fetch_failed' | 'no_recipe_found' | 'unreadable_photo' | 'timeout' | 'daily_limit' | 'unknown';

// ---------------------------------------------------------------------------
// Links: the page's schema.org Recipe (JSON-LD)
// ---------------------------------------------------------------------------

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°' };

/** Plain text from a JSON-LD string: no tags, entities decoded, spaces tidied. */
export function plainText(s: string): string {
  return s
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** Minutes in an ISO 8601 duration ("PT1H15M" → 75), or null. */
export function isoMinutes(d: unknown): number | null {
  if (typeof d !== 'string') return null;
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:\d+(?:\.\d+)?S)?)?$/i.exec(d.trim());
  if (!m || d.trim() === 'P' || d.trim() === 'PT') return null;
  const mins = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return mins > 0 ? Math.round(mins) : null;
}

/** "Serves 4", "4 servings", ["4", "4 people"], 4 → 4. Ranges take the first number. */
export function servingsFrom(y: unknown): number | null {
  const values = Array.isArray(y) ? y : [y];
  for (const v of values) {
    const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(/(\d+)/.exec(v)?.[1]) : NaN;
    if (Number.isFinite(n) && n > 0) return Math.round(n);
  }
  return null;
}

const isType = (node: Record<string, unknown>, type: string) => {
  const t = node['@type'];
  return t === type || (Array.isArray(t) && t.includes(type));
};

/** Every object in a JSON-LD value, depth first (arrays, @graph, nested objects). */
function* nodes(v: unknown, depth = 0): Generator<Record<string, unknown>> {
  if (depth > 8 || !v || typeof v !== 'object') return;
  if (Array.isArray(v)) {
    for (const x of v) yield* nodes(x, depth + 1);
    return;
  }
  const o = v as Record<string, unknown>;
  yield o;
  for (const x of Object.values(o)) if (x && typeof x === 'object') yield* nodes(x, depth + 1);
}

/** Method steps from recipeInstructions: a string, HowToStep[], or HowToSection[] of steps. */
export function stepsFrom(ins: unknown): string[] {
  const out: string[] = [];
  const add = (s: string) => {
    for (const line of s.split(/\n+/)) {
      const t = plainText(line).replace(/^\d+[.)]\s+/, '');
      if (t) out.push(t);
    }
  };
  const walk = (v: unknown, depth: number) => {
    if (depth > 5 || v == null) return;
    if (typeof v === 'string') add(v);
    else if (Array.isArray(v)) v.forEach((x) => walk(x, depth + 1));
    else if (typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (o.itemListElement) walk(o.itemListElement, depth + 1);
      else if (typeof o.text === 'string') add(o.text);
      else if (typeof o.name === 'string') add(o.name);
    }
  };
  walk(ins, 0);
  return out;
}

/** The first schema.org Recipe in a page's JSON-LD, or null. */
export function recipeFromHtml(html: string, url?: string): RawRecipe | null {
  const scripts = html.matchAll(/<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, body] of scripts) {
    let data: unknown;
    try {
      data = JSON.parse(body!.trim());
    } catch {
      continue;
    }
    for (const node of nodes(data)) {
      if (!isType(node, 'Recipe')) continue;
      const ings = node.recipeIngredient ?? node.ingredients;
      const lines = (Array.isArray(ings) ? ings : typeof ings === 'string' ? [ings] : [])
        .filter((x): x is string => typeof x === 'string')
        .map(plainText)
        .filter(Boolean);
      const name = typeof node.name === 'string' ? plainText(node.name) : '';
      if (!name || !lines.length) continue;
      const total = isoMinutes(node.totalTime);
      const parts = (isoMinutes(node.prepTime) ?? 0) + (isoMinutes(node.cookTime) ?? 0);
      return {
        name,
        servings: servingsFrom(node.recipeYield),
        minutes: total ?? (parts || null),
        ingredients: lines.map((text) => ({ text })),
        steps: stepsFrom(node.recipeInstructions),
        ...(url ? { url } : {}),
      };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Links: only public web pages
// ---------------------------------------------------------------------------

/** A URL the import may fetch: http(s), a public host name, no credentials, default ports. */
export function fetchableUrl(raw: string): URL | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== '80' && u.port !== '443') return null;
  return isPublicHost(u.hostname) ? u : null;
}

/** False for localhost, internal names and private, loopback or link-local addresses. */
export function isPublicHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!h || !h.includes('.') && !h.includes(':')) return false;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|localdomain)$/.test(h)) return false;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) return isPublicIPv4(v4.slice(1).map(Number));
  if (h.includes(':')) return isPublicIPv6(h);
  // A name made only of digits and dots that isn't a dotted quad (e.g. "2130706433") is refused.
  return !/^[\d.]+$/.test(h);
}

export function isPublicIPv4([a, b]: number[]): boolean {
  if (a === undefined || b === undefined) return false;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  return true;
}

export function isPublicIPv6(h: string): boolean {
  const s = h.toLowerCase();
  if (s === '::' || s === '::1') return false;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (mapped) return isPublicIPv4(mapped[1]!.split('.').map(Number));
  if (/^::ffff:/.test(s)) return false;
  if (/^f[cd]/.test(s) || /^fe[89ab]/.test(s) || /^ff/.test(s)) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Photos: the model's reply, checked
// ---------------------------------------------------------------------------

/** What the model is asked to return for a cookbook page (structured outputs). */
export const PHOTO_SCHEMA = {
  type: 'object',
  properties: {
    found: { type: 'boolean', description: 'False if the photo shows no readable recipe.' },
    name: { type: 'string' },
    servings: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
    minutes: { anyOf: [{ type: 'integer' }, { type: 'null' }], description: 'Total time in minutes, if the page says.' },
    ingredients: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string', description: 'The ingredient line exactly as printed.' },
          name: { type: 'string', description: 'The ingredient alone, e.g. "chopped tomatoes".' },
          quantity: { anyOf: [{ type: 'number' }, { type: 'null' }] },
          unit: { anyOf: [{ type: 'string' }, { type: 'null' }], description: 'e.g. g, kg, ml, tbsp, tsp, tin, clove; null for a count.' },
        },
        required: ['text', 'name', 'quantity', 'unit'],
        additionalProperties: false,
      },
    },
    steps: { type: 'array', items: { type: 'string' } },
  },
  required: ['found', 'name', 'servings', 'minutes', 'ingredients', 'steps'],
  additionalProperties: false,
} as const;

export const PHOTO_PROMPT =
  'This is a photo of a cookbook page. Read the recipe on it. Copy each ingredient line as printed, ' +
  'and split it into the ingredient name, the quantity (as a number, e.g. 0.5 for ½) and the unit. ' +
  'Copy the method as separate steps, without step numbers. Use British English as printed. ' +
  'If the page has no recipe or can’t be read, set found to false and leave the lists empty.';

const MAX_LINES = 60;
const MAX_TEXT = 500;

/** The model's JSON as a RawRecipe, or null if it isn't a readable recipe. Never trusts the shape. */
export function recipeFromPhotoReply(json: unknown): RawRecipe | null {
  if (!json || typeof json !== 'object') return null;
  const o = json as Record<string, unknown>;
  if (o.found !== true || typeof o.name !== 'string' || !o.name.trim() || !Array.isArray(o.ingredients)) return null;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
  const str = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, MAX_TEXT) : '');
  const ingredients: RawIngredient[] = [];
  for (const i of o.ingredients.slice(0, MAX_LINES)) {
    if (!i || typeof i !== 'object') continue;
    const r = i as Record<string, unknown>;
    const text = str(r.text) || str(r.name);
    if (!text) continue;
    ingredients.push({ text, name: str(r.name) || undefined, quantity: num(r.quantity), unit: str(r.unit) || null });
  }
  if (!ingredients.length) return null;
  const steps = Array.isArray(o.steps) ? o.steps.slice(0, MAX_LINES).map(str).filter(Boolean) : [];
  const servings = num(o.servings);
  const minutes = num(o.minutes);
  return { name: str(o.name), servings: servings && Math.round(servings), minutes: minutes && Math.round(minutes), ingredients, steps };
}
