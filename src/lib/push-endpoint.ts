/**
 * Services de notification des navigateurs. L'adresse d'envoi vient de
 * l'appareil : sans cette liste, une personne connectée pourrait faire appeler
 * n'importe quelle adresse par notre serveur, y compris interne.
 */
const HOSTS = ['fcm.googleapis.com', 'android.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'];
const SUFFIXES = ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'];

export function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return false;
    return HOSTS.includes(u.hostname) || SUFFIXES.some((s) => u.hostname.endsWith(s));
  } catch {
    return false;
  }
}
