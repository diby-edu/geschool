import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { recordEvent, type JournalKind } from '@/services/test-journal';

/**
 * Ce que l'écran signale au mouchard du test complet (0174) : erreurs à
 * l'écran, pages d'erreur, pages lentes, signalements du testeur. Sans effet
 * quand le mouchard est éteint. La personne vient du jeton de session.
 */
const KINDS = new Set<JournalKind>(['client_error', 'page_error', 'slow', 'report']);

export async function POST(request: Request) {
  let body: { kind?: string; message?: string; path?: string; detail?: Record<string, unknown> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (!body.kind || !KINDS.has(body.kind as JournalKind) || typeof body.message !== 'string') return new NextResponse(null, { status: 400 });

  let userId: string | null = null;
  try {
    const { data } = await (await createClient()).auth.getClaims();
    userId = (data?.claims?.sub as string | undefined) ?? null;
  } catch {
    userId = null;
  }
  // Un détail trop gros est gardé en texte tronqué plutôt que refusé.
  const raw = body.detail && typeof body.detail === 'object' ? JSON.stringify(body.detail) : '{}';
  const detail: Record<string, unknown> = raw.length <= 8000 ? (JSON.parse(raw) as Record<string, unknown>) : { tronque: raw.slice(0, 8000) };
  await recordEvent({
    kind: body.kind as JournalKind,
    message: body.message,
    path: typeof body.path === 'string' ? body.path : null,
    userId,
    detail: { ...detail, userAgent: request.headers.get('user-agent')?.slice(0, 300) ?? null },
  });
  return new NextResponse(null, { status: 204 });
}
