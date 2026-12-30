import { readFileSync } from 'node:fs';

/** Même vérification du certificat que src/lib/db-ssl.ts, pour les scripts. */
const { pem } = JSON.parse(readFileSync(new URL('../src/lib/supabase-ca.json', import.meta.url), 'utf8'));
export const dbSsl = { ca: pem, rejectUnauthorized: true };

/** Une base sur la machine elle-même (base jetable de la CI) n'a pas de HTTPS ; toute autre, si. */
export const isLocalDb = (url) => ['127.0.0.1', 'localhost'].includes(new URL(url).hostname);
export const dbSslFor = (url) => (isLocalDb(url) ? false : dbSsl);
