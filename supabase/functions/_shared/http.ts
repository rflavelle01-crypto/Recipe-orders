// Shared by the Edge Functions (Deno).
import type { ImportFailure, RawRecipe } from './recipe-source.ts';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

/** The app reads `{ recipe }` or `{ error }`; a failure is still a 200 so its reason reaches the app. */
export const ok = (recipe: RawRecipe) => json({ recipe });
export const fail = (error: ImportFailure) => json({ error });

const BEAT_MS = 5_000;
const SPACES = new TextEncoder().encode(' '.repeat(1024));

/**
 * Answers at once and sends spaces until the work is done, then its JSON (which may start with
 * spaces). Safari drops a request that's had no data for a minute, and Claude can take longer.
 */
export function whileWorking(work: Promise<Response>): Response {
  let beat: ReturnType<typeof setInterval> | undefined;
  const body = new ReadableStream<Uint8Array>({
    async start(out) {
      const send = (b: Uint8Array) => {
        try {
          out.enqueue(b);
        } catch {
          // They've gone.
          clearInterval(beat);
        }
      };
      send(SPACES);
      beat = setInterval(() => send(SPACES), BEAT_MS);
      const text = await work.then((r) => r.text()).catch(() => '{"error":"unknown"}');
      clearInterval(beat);
      send(new TextEncoder().encode(text));
      try {
        out.close();
      } catch {
        // They've gone.
      }
    },
    cancel: () => clearInterval(beat),
  });
  // no-transform: nothing on the way should hold it back to compress it.
  return new Response(body, { headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store, no-transform' } });
}
