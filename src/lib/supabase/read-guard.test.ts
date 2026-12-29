import { describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { isAppError } from '@/lib/errors';
import { guardReads, isTimeout } from './read-guard';

function client(status: number, body: unknown, onSilent?: (t: string, e: { code?: string }) => void) {
  const fetch = vi.fn(async () => {
    if (status === 0) throw new TypeError('fetch failed');
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  });
  const c = createClient('http://base.test', 'cle', { global: { fetch: fetch as unknown as typeof globalThis.fetch }, auth: { persistSession: false } });
  return guardReads(c, onSilent);
}

describe('guardReads', () => {
  it('rend les lignes quand tout va bien, y compris une vraie liste vide', async () => {
    expect((await client(200, [{ id: 1 }]).from('students').select('id').eq('id', 1).order('id')).data).toEqual([{ id: 1 }]);
    expect((await client(200, []).from('students').select('id')).data).toEqual([]);
  });

  it('lève une erreur claire quand la base ne répond pas ou dépasse le délai', async () => {
    const down = client(0, null).from('students').select('id').retry(false).then((r) => r, (e: unknown) => e);
    const late = client(500, { code: '57014', message: 'canceling statement' }).from('students').select('id').eq('id', 1).maybeSingle().then((r) => r, (e: unknown) => e);
    expect(isTimeout(await late)).toBe(true); // un indicateur lent doit rester reconnaissable
    expect(isTimeout(await down)).toBe(false);
    for (const e of await Promise.all([down, late])) {
      expect(isAppError(e)).toBe(true);
      expect((e as Error).message).toContain('temporairement indisponible');
      expect((e as Error).message).not.toContain('canceling');
    }
  });

  it('laisse passer un refus de droits, et signale un défaut du code', async () => {
    const seen = vi.fn();
    const refused = await client(403, { code: '42501', message: 'permission denied' }, seen).from('students').select('id');
    expect(refused.error?.code).toBe('42501');
    expect(seen).not.toHaveBeenCalled();
    const bug = await client(400, { code: '42703', message: 'column x does not exist' }, seen).from('students').select('x');
    expect(bug.error?.code).toBe('42703');
    expect(seen).toHaveBeenCalledWith('students', expect.objectContaining({ code: '42703' }));
  });

  it('ne touche pas aux écritures', async () => {
    const r = await client(500, { code: 'XX000', message: 'panne' }).from('students').insert({ id: 1 }).select('id');
    expect(r.error?.code).toBe('XX000');
  });
});
