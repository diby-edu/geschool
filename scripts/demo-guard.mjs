/**
 * Garde commune aux scripts qui créent des comptes de démonstration.
 *
 * Le dépôt est public : aucun mot de passe par défaut n'y est écrit. Et la base du
 * poste peut être celle de la production : sur une base distante, il faut nommer
 * son hôte exact, pour ne jamais y écrire par distraction.
 *
 *   DEMO_PASSWORD     12 caractères au moins, choisi par vous
 *   DEMO_ALLOW_HOST   hôte de NEXT_PUBLIC_SUPABASE_URL, si la base est distante
 */
export function requireDemoPassword() {
  const password = process.env.DEMO_PASSWORD ?? '';
  if (password.length < 12) {
    console.error('DEMO_PASSWORD requis (12 caractères au moins). Aucun mot de passe par défaut.');
    process.exit(1);
  }
  const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://inconnu').hostname;
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(host);
  if (process.env.NODE_ENV === 'production' || (!local && process.env.DEMO_ALLOW_HOST !== host)) {
    console.error(`Refusé : la base « ${host} » est distante, c'est peut-être la production.`);
    console.error('Pour continuer malgré tout, donnez son hôte exact dans DEMO_ALLOW_HOST.');
    process.exit(1);
  }
  return password;
}
