// "Photo of a cookbook page" (spec section 8): the app uploads the photo to Storage, then this
// reads it with Claude (vision, structured output) and deletes it.
// POST { path } → { recipe } or { error }. Needs a signed-in user; Storage's policies make sure
// the photo is in their household's folder.
import Anthropic from 'npm:@anthropic-ai/sdk@1.22.0';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';

import { takeAllowance } from '../_shared/allowance.ts';
import { cors, fail, json, ok, whileWorking } from '../_shared/http.ts';
import { PHOTO_PROMPT, PHOTO_SCHEMA, recipeFromPhotoReply } from '../_shared/recipe-source.ts';

const BUCKET = 'recipe-photos';
const MAX_BYTES = 5_000_000;
const TYPES: Record<string, 'image/jpeg' | 'image/png' | 'image/webp'> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

// Reads ANTHROPIC_API_KEY (a Supabase secret). ANTHROPIC_BASE_URL is only set for local tests.
const anthropic = new Anthropic({ timeout: 90_000, maxRetries: 1 });

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'unknown' }, 405);
  return whileWorking(handle(req));
});

async function handle(req: Request): Promise<Response> {
  let path: unknown;
  try {
    path = (await req.json())?.path;
  } catch {
    return fail('unknown');
  }
  const type = typeof path === 'string' ? TYPES[path.split('.').pop()?.toLowerCase() ?? ''] : undefined;
  if (typeof path !== 'string' || !type || path.includes('..')) return fail('unknown');

  // As the signed-in user, so Storage's policies apply.
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });

  try {
    const { data: file, error } = await supabase.storage.from(BUCKET).download(path);
    if (error || !file) return fail('unknown');
    if (file.size > MAX_BYTES) return fail('unreadable_photo');
    const allowed = await takeAllowance(req, 'photo');
    if (allowed !== 'ok') return fail(allowed === 'used' ? 'daily_limit' : 'unknown');
    const data = encodeBase64(new Uint8Array(await file.arrayBuffer()));

    const reply = await anthropic.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      // A refused request is retried on the fallback model the API picks.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: PHOTO_SCHEMA } },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: type, data } },
            { type: 'text', text: PHOTO_PROMPT },
          ],
        },
      ],
    } as never);

    const message = reply as unknown as { stop_reason: string; content: { type: string; text?: string }[] };
    if (message.stop_reason === 'refusal' || message.stop_reason === 'max_tokens') return fail('unreadable_photo');
    const text = message.content.find((b) => b.type === 'text')?.text ?? '';
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
    const recipe = recipeFromPhotoReply(parsed);
    return recipe ? ok(recipe) : fail('unreadable_photo');
  } catch (e) {
    if (e instanceof Anthropic.APIConnectionTimeoutError) return fail('timeout');
    console.error('import-photo', e instanceof Anthropic.APIError ? `${e.status} ${e.name}` : String(e));
    return fail('unknown');
  } finally {
    // The photo is only needed while it's read.
    await supabase.storage.from(BUCKET).remove([path]).catch(() => undefined);
  }
}
