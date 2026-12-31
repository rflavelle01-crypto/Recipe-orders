// Dinner ideas online (agreed, milestone 14): recipe pages that use what's at home, found with
// Claude's web search. POST { have: string[], wish?: string } → { ideas } or { error }.
// Needs a signed-in user (the gateway checks the JWT). Only ingredient names are sent.
import Anthropic from 'npm:@anthropic-ai/sdk@1.22.0';

import { takeAllowance } from '../_shared/allowance.ts';
import { cors, json, whileWorking } from '../_shared/http.ts';
import { ideasFailure, ideasFromReply, ideasInput, ideasPrompt, type IdeasFailure } from '../_shared/ideas.ts';

// Reads ANTHROPIC_API_KEY (a Supabase secret). ANTHROPIC_BASE_URL is only set for local tests.
const KEY = Deno.env.get('ANTHROPIC_API_KEY');
const anthropic = new Anthropic({ apiKey: KEY ?? 'missing', maxRetries: 1 });
/** Everything, retries and resumes included: Supabase drops a request after 150 seconds. */
const TIME_LIMIT_MS = 125_000;
/** A long search can pause; it's resumed at most this many times. */
const MAX_RESUMES = 3;

/** `code`: the Claude API's status, or where it went wrong, shown when we can't say more. */
const fail = (error: IdeasFailure, code?: number | string) => json({ error, code });

type Block = { type: string; text?: string };
type Reply = { stop_reason: string; content: Block[] };

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'unknown' }, 405);
  return whileWorking(handle(req));
});

async function handle(req: Request): Promise<Response> {
  let input: ReturnType<typeof ideasInput> = null;
  try {
    input = ideasInput(await req.json());
  } catch {
    input = null;
  }
  if (!input) return fail('unknown', 'request');
  if (!KEY) return fail('not_set_up');
  const allowed = await takeAllowance(req, 'ideas');
  if (allowed !== 'ok') return allowed === 'used' ? fail('daily_limit') : fail('unknown', 'limit check');
  const signal = AbortSignal.timeout(TIME_LIMIT_MS);

  try {
    const messages: { role: 'user' | 'assistant'; content: unknown }[] = [{ role: 'user', content: ideasPrompt(input) }];
    let reply: Reply | null = null;
    for (let i = 0; i <= MAX_RESUMES; i++) {
      reply = (await anthropic.beta.messages.create({
        model: 'claude-opus-5-5',
        max_tokens: 16000,
        // A refused request is retried on the fallback model the API picks.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        // Called directly: searches run from code (the default) don't count towards max_uses, so one
        // request could go on searching until the time limit.
        tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 2, allowed_callers: ['direct'], user_location: { type: 'approximate', country: 'GB' } }],
        messages,
      } as never, { signal })) as unknown as Reply;
      if (reply.stop_reason !== 'pause_turn') break;
      // Sent back unchanged, the server carries on where it stopped.
      messages.push({ role: 'assistant', content: reply.content });
    }
    if (!reply || reply.stop_reason === 'refusal' || reply.stop_reason === 'pause_turn') return fail('nothing_found');
    const text = reply.content
      .filter((b) => b.type === 'text')
      .map((b) => b.text ?? '')
      .join('');
    const ideas = ideasFromReply(text, input.have);
    return ideas.length ? json({ ideas }) : fail('nothing_found');
  } catch (e) {
    if (signal.aborted || e instanceof Anthropic.APIConnectionTimeoutError) return fail('timeout');
    console.error('dinner-ideas', e instanceof Anthropic.APIError ? `${e.status} ${e.name}` : String(e));
    return e instanceof Anthropic.APIError ? fail(ideasFailure(e.status, e.message), e.status) : fail('unknown', e instanceof Error ? e.name : 'server');
  }
}
