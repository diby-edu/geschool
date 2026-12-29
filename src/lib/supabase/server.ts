import 'server-only';

import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { publicEnv } from '@/lib/env';
import { getUserWithRetry } from '@/lib/supabase/get-user';
import { supabaseFetch } from '@/lib/supabase/limited-fetch';
import { guardReads } from '@/lib/supabase/read-guard';
import type { Database } from '@/types/database';

/**
 * Client Supabase serveur, agissant SOUS L'IDENTITE DE L'UTILISATEUR.
 *
 * C'est le client par defaut de toute l'application serveur (ADR-013) : la RLS
 * s'applique donc aussi au code serveur, en defense en profondeur derriere les
 * verifications RBAC applicatives.
 *
 * Ne jamais lui substituer le client admin "parce que la requete est refusee" :
 * un refus signale une policy a corriger ou un droit reellement absent.
 */
export async function createClient() {
  const cookieStore = await cookies();

  const client = createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      global: { fetch: supabaseFetch },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Appel depuis un Server Component : l'ecriture de cookie y est
            // interdite. Le middleware rafraichit deja la session, cette
            // situation est donc sans consequence.
          }
        },
      },
    },
  );
  // Une base en panne lève une erreur au lieu de ressembler à une liste vide.
  return guardReads(client, reportSilentError);
}

/** Lecture refusée par la base pour un défaut du code : notée une fois par heure (page Technique). */
const reported = new Map<string, number>();
function reportSilentError(table: string, error: { message?: string; code?: string }): void {
  const message = `Lecture ${table} : ${error.code ?? ''} ${error.message ?? ''}`.trim();
  const now = Date.now();
  if (now - (reported.get(message) ?? 0) < 3_600_000) return;
  if (reported.size > 500) reported.clear();
  reported.set(message, now);
  console.error(`[lecture] ${message}`);
  void import('@/services/app-errors').then((m) => m.logAppError({ message, path: table })).catch(() => undefined);
}

/**
 * Utilisateur authentifie, ou null.
 *
 * Utilise getUser() et non getSession() : getSession() se contente de lire le
 * cookie, dont le contenu n'est pas verifie cote serveur. getUser() valide le
 * jeton aupres de Supabase. La distinction est une frontiere de securite.
 * Une panne passagere du reseau est rejouee (voir get-user.ts) au lieu de passer
 * pour une deconnexion.
 */
export async function getAuthenticatedUser() {
  const supabase = await createClient();
  return getUserWithRetry(supabase);
}
