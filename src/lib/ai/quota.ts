/**
 * Nombre d'appels à l'IA permis par école et par jour : une école ne peut pas,
 * par erreur ou par abus, faire exploser la facture. Au-delà, la proposition
 * vient des règles (gratuites) : rien ne se bloque. Compteur en mémoire : un
 * seul serveur, et un redémarrage qui le remet à zéro est sans gravité.
 */
export const AI_DAILY_LIMIT = 300;

let day = '';
const used = new Map<string, number>();

export function takeAiCall(schoolId: string, now = new Date(), limit = AI_DAILY_LIMIT): boolean {
  const today = now.toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    used.clear();
  }
  const n = used.get(schoolId) ?? 0;
  if (n >= limit) return false;
  used.set(schoolId, n + 1);
  return true;
}
