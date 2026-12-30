/**
 * Jours avant la fin du nom de domaine, lus dans le registre public (RDAP). En
 * décembre 2026, l'ancien domaine a expiré sans que rien ne prévienne.
 */
type Rdap = { events?: { eventAction?: string; eventDate?: string }[] };

export function expiryFromRdap(body: unknown): Date | null {
  const e = ((body as Rdap | null)?.events ?? []).find((x) => x.eventAction === 'expiration');
  const d = e?.eventDate ? new Date(e.eventDate) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

/** « ecole.pagio.site » → [« pagio.site », « ecole.pagio.site »] : le domaine acheté a deux ou trois parties. */
export function candidates(host: string): string[] {
  if (/^[\d.]+$/.test(host) || host.includes(':')) return [];
  const parts = host.split('.').filter(Boolean);
  return [2, 3].filter((n) => parts.length >= n).map((n) => parts.slice(-n).join('.'));
}

let memo: { host: string; until: number; expires: Date | null } | null = null;

/** null : inconnu (registre muet, adresse locale). Jamais une alerte à lui seul. */
export async function domainDaysLeft(url: string, now = Date.now(), get: typeof fetch = fetch): Promise<number | null> {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return null;
  }
  if (!memo || memo.host !== host || memo.until < now) {
    let expires: Date | null = null;
    for (const name of candidates(host)) {
      try {
        const r = await get(`https://rdap.org/domain/${name}`, { signal: AbortSignal.timeout(8000), headers: { accept: 'application/rdap+json' } });
        if (r.ok) expires = expiryFromRdap(await r.json());
      } catch {
        // registre injoignable : on réessaiera
      }
      if (expires) break;
    }
    // Une date ne change qu'au renouvellement : une lecture par demi-journée suffit.
    memo = { host, until: now + (expires ? 12 : 1) * 3_600_000, expires };
  }
  return memo.expires ? (memo.expires.getTime() - now) / 86_400_000 : null;
}
