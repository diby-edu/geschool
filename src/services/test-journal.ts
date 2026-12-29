import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { createShortMemo } from '@/lib/short-memo';

/**
 * Le mouchard du test complet (0174) : note tout ce qui cloche pendant le test
 * de bout en bout — erreurs du serveur et de l'écran, actions refusées, pages
 * lentes, signalements du testeur. Allumé ou éteint dans platform_settings
 * (namespace « mouchard ») ; éteint, il ne coûte qu'une lecture toutes les
 * 30 s. Ne lève JAMAIS : noter un souci ne doit pas en créer un second.
 */

export type JournalKind = 'server_error' | 'client_error' | 'page_error' | 'refused' | 'slow' | 'report';

const memo = createShortMemo<boolean>(30_000);

export function mouchardOn(): Promise<boolean> {
  return memo('on', async () => {
    const { data } = await createAdminClient('errors.log').from('platform_settings').select('settings').eq('namespace', 'mouchard').maybeSingle();
    return (data?.settings as { enabled?: boolean } | null)?.enabled === true;
  }).catch(() => false);
}

// Garde-fou : une page qui boucle sur une erreur ne doit pas remplir la base.
let windowStart = 0;
let inWindow = 0;
const MAX_PER_MINUTE = 120;

const schoolOf = (path: string | null | undefined) => path?.match(/\/e\/([^/?#]+)/)?.[1] ?? null;

export async function recordEvent(e: {
  kind: JournalKind;
  message: string;
  path?: string | null;
  userId?: string | null;
  detail?: Record<string, unknown>;
}): Promise<void> {
  try {
    if (!(await mouchardOn())) return;
    const now = Date.now();
    if (now - windowStart > 60_000) {
      windowStart = now;
      inWindow = 0;
    }
    if (++inWindow > MAX_PER_MINUTE) return;
    await createAdminClient('errors.log').from('test_journal' as never).insert({
      kind: e.kind,
      message: e.message.slice(0, 2000),
      path: e.path?.slice(0, 500) ?? null,
      school_slug: schoolOf(e.path),
      user_id: e.userId ?? null,
      detail: e.detail ?? {},
    } as never);
  } catch {
    // Rien : le mouchard est une aide, pas une condition.
  }
}

/**
 * Une action de formulaire refusée ou en échec (lib/forms) : la page d'où elle
 * vient (en-tête Referer) et la personne (jeton de session, sans appel réseau).
 */
export async function recordActionError(error: unknown, kind: 'refused' | 'unexpected'): Promise<void> {
  try {
    if (!(await mouchardOn())) return;
    const { headers } = await import('next/headers');
    const h = await headers();
    let userId: string | null = null;
    try {
      const { createClient } = await import('@/lib/supabase/server');
      const { data } = await (await createClient()).auth.getClaims();
      userId = (data?.claims?.sub as string | undefined) ?? null;
    } catch {
      userId = null;
    }
    const err = error as { name?: string; message?: string; code?: string; stack?: string };
    let path: string | null = null;
    try {
      path = h.get('referer') ? new URL(h.get('referer')!).pathname : null;
    } catch {
      path = null;
    }
    await recordEvent({
      kind: 'refused',
      message: `${kind === 'unexpected' ? 'Échec inattendu' : 'Refus'} : ${err?.message ?? String(error)}`,
      path,
      userId,
      detail: { type: err?.name ?? null, code: err?.code ?? null, stack: kind === 'unexpected' ? (err?.stack ?? '').slice(0, 2000) : null },
    });
  } catch {
    // idem
  }
}
