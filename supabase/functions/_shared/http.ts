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
