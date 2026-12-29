import ca from './supabase-ca.json';

/**
 * Connexion directe à la base (pg, pg-boss) : le certificat du serveur est
 * VÉRIFIÉ. Sans cela, un intermédiaire sur le réseau pourrait se faire passer
 * pour la base et lire le mot de passe comme les données. Supabase signe avec sa
 * propre autorité, absente des listes de Node : on la fournit.
 */
export const DB_CA: string = ca.pem;
export const dbSsl = () => ({ ca: DB_CA, rejectUnauthorized: true });
