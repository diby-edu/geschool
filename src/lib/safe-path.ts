/**
 * Un chemin de NOTRE site, ou `fallback`. Refuse tout ce qu'un navigateur lirait
 * comme une autre adresse : « //site », « /\site » (l'antislash vaut une barre),
 * caractères de contrôle.
 */
export function safeInternalPath(next: unknown, fallback = '/'): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//')) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(next)) return fallback;
  return next;
}
