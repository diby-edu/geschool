import { NextResponse } from 'next/server';
import { publicEnv } from '@/lib/env';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Sonde de sante, consommee par la supervision du VPS et par le script de
 * deploiement (bascule du lien symbolique uniquement si la nouvelle version
 * repond).
 *
 * Elle ne rapporte QUE ce qu'elle a reellement verifie. Une sonde qui renvoie
 * « ok » sans rien controler est pire que pas de sonde du tout : elle donne
 * une fausse assurance au moment ou l'on en a le plus besoin.
 *
 * `?base=1` : teste AUSSI la base, et repond 503 si elle ne repond pas. Pour une
 * surveillance exterieure ; le deploiement, lui, garde la sonde simple (une base
 * lente ne doit pas faire annuler une bonne version). Resultat garde 20 s : appeler
 * cette adresse en boucle ne charge pas la base.
 *
 * Aucune information sensible n'est exposee : ni version de dependance, ni
 * nom d'hote, ni detail d'erreur.
 */
let base: { at: number; ok: Promise<boolean> } | null = null;

async function probeDatabase(): Promise<boolean> {
  try {
    const r = await fetch(`${publicEnv.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/rpc/platform_contact_public`, {
      method: 'POST',
      headers: { apikey: publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, 'content-type': 'application/json' },
      body: '{}',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    return r.ok;
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get('base') === '1') {
    if (!base || Date.now() - base.at > 20_000) base = { at: Date.now(), ok: probeDatabase() };
    const ok = await base.ok;
    return NextResponse.json(
      { status: ok ? 'ok' : 'down', checked: ['process', 'database'], timestamp: new Date().toISOString() },
      { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  return NextResponse.json(
    {
      status: 'ok',
      checked: ['process'],
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
