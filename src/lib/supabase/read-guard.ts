import { ExternalServiceError } from '@/lib/errors';

/**
 * Une panne ne doit pas ressembler à une liste vide.
 *
 * Supabase ne lève pas d'erreur : il rend `{ data: null, error }`. Beaucoup
 * d'écrans ne lisent que `data` et affichaient donc « Aucun élève » quand la
 * base ne répondait pas. Ici, une LECTURE de table qui échoue pour une raison
 * technique (réseau, délai dépassé, base en panne : statut 0 ou 5xx) lève une
 * erreur : l'écran « Une erreur est survenue » s'affiche, avec « Réessayer ».
 *
 * Restent inchangés : les écritures, les fonctions (`rpc`, voir rpc.ts) et les
 * refus ordinaires (droit absent, ligne introuvable, identifiant mal formé).
 * Une autre erreur de lecture (colonne inconnue…) est un défaut du code : elle
 * est signalée à `onSilentError`, sans changer ce que reçoit l'écran.
 */

type Result = { error: { message?: string; code?: string } | null; status: number };
type Thenable = { then: (ok?: ((r: Result) => unknown) | null, ko?: ((e: unknown) => unknown) | null) => PromiseLike<unknown> };

const ORDINARY = new Set(['42501', 'PGRST103', 'PGRST116', '22P02', 'PGRST301', 'PGRST302', 'PGRST303']);

export const isTechnicalFailure = (r: Result) => r.error !== null && (r.status === 0 || r.status >= 500);

/** Délai dépassé en base (57014), que l'erreur vienne de Supabase ou du garde (qui la garde en `cause`). */
export function isTimeout(e: unknown): boolean {
  if (!e || typeof e !== 'object') return false;
  const { code, message, cause } = e as { code?: unknown; message?: unknown; cause?: unknown };
  return code === '57014' || (typeof message === 'string' && message.includes('statement timeout')) || isTimeout(cause);
}

function guardBuilder<T>(builder: T, table: string, onSilentError?: (table: string, error: { message?: string; code?: string }) => void): T {
  const b = builder as Thenable;
  const original = b.then;
  // Les filtres (.eq, .order, .single…) rendent le même objet : le garde les suit.
  b.then = (ok, ko) =>
    (original.call(builder, (r: Result) => {
      if (isTechnicalFailure(r)) throw new ExternalServiceError('de données', r.error);
      if (r.error && !ORDINARY.has(r.error.code ?? '')) onSilentError?.(table, r.error);
      return r;
    }) as Promise<Result>).then(ok, ko);
  return builder;
}

/** Pose le garde sur toutes les lectures `client.from(table).select(…)`. */
export function guardReads<C extends { from: (table: never) => unknown }>(
  client: C,
  onSilentError?: (table: string, error: { message?: string; code?: string }) => void,
): C {
  const from = client.from.bind(client) as (table: string) => { select: (...args: unknown[]) => unknown };
  client.from = ((table: string) => {
    const query = from(table);
    const select = query.select.bind(query);
    query.select = (...args) => guardBuilder(select(...args), table, onSilentError);
    return query;
  }) as unknown as C['from'];
  return client;
}
