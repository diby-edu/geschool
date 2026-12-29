import { readFileSync } from 'node:fs';

/** Même vérification du certificat que src/lib/db-ssl.ts, pour les scripts. */
const { pem } = JSON.parse(readFileSync(new URL('../src/lib/supabase-ca.json', import.meta.url), 'utf8'));
export const dbSsl = { ca: pem, rejectUnauthorized: true };
