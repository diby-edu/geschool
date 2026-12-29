import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { publicEnv } from '@/lib/env';
import { safeInternalPath } from '@/lib/safe-path';
import { PASSWORD_RESET_COOKIE, PASSWORD_RESET_MAX_AGE } from '@/lib/auth/reset-cookie';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Point d'atterrissage des liens Supabase Auth (reinitialisation de mot de
 * passe). Echange le code contre une session, puis renvoie vers `next` — un
 * chemin interne uniquement, jamais une URL absolue (open redirect).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  // Derrière nginx, l'origine vue par Next est « localhost:3110 » : les liens
  // reçus par e-mail menaient nulle part (constaté en ligne le 29/12/2026).
  const origin = publicEnv.NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
  const code = searchParams.get('code');
  const next = safeInternalPath(searchParams.get('next'), '/first-login');

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const response = NextResponse.redirect(`${origin}${next}`);
      if (next === '/first-login') {
        response.cookies.set(PASSWORD_RESET_COOKIE, '1', {
          httpOnly: true,
          sameSite: 'lax',
          secure: origin.startsWith('https:'),
          maxAge: PASSWORD_RESET_MAX_AGE,
          path: '/',
        });
      }
      return response;
    }
  }

  return NextResponse.redirect(`${origin}/login?error=lien_invalide`);
}
