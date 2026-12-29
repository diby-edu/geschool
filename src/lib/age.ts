/**
 * Âge en années révolues à une date donnée (aujourd'hui par défaut), depuis une
 * date de naissance « AAAA-MM-JJ ». null si la date manque ou est invalide.
 */
export function ageOn(birthDate: string | null | undefined, on: Date = new Date()): number | null {
  const m = birthDate ? /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDate) : null;
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let age = on.getFullYear() - y;
  if (on.getMonth() + 1 < mo || (on.getMonth() + 1 === mo && on.getDate() < d)) age--;
  return age >= 0 && age < 120 ? age : null;
}

/** « 12 ans », ou null : à afficher à côté du nom d'un élève (remarque du 01/11). */
export function ageLabel(birthDate: string | null | undefined): string | null {
  const a = ageOn(birthDate);
  return a === null ? null : `${a} an${a > 1 ? 's' : ''}`;
}
