// The daily limit on what's charged to the Claude account: asked before each paid call, as the
// signed-in person. Anything but a clear yes stops the call.
export async function takeAllowance(req: Request, kind: 'ideas' | 'photo'): Promise<'ok' | 'used' | 'failed'> {
  try {
    const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/take_allowance`, {
      method: 'POST',
      headers: { apikey: req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? '', Authorization: req.headers.get('Authorization') ?? '', 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_kind: kind }),
      signal: AbortSignal.timeout(10_000),
    });
    const yes = await res.json();
    if (res.ok && typeof yes === 'boolean') return yes ? 'ok' : 'used';
    console.error('take_allowance', res.status);
  } catch (e) {
    console.error('take_allowance', String(e));
  }
  return 'failed';
}
