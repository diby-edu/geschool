// Déchiffre une sauvegarde (.enc). Autonome : Node suffit, pas besoin de l'application.
//
//   node --env-file=<fichier de configuration> scripts/backup-decrypt.mjs <copie.enc> <sortie>
//
// La clé est lue dans BACKUP_ENCRYPTION_KEY, jamais en argument (elle resterait
// dans l'historique du terminal). Une copie abîmée ou modifiée est refusée, et le
// fichier de sortie est alors effacé. Voir docs/DEPLOYMENT.md, section 8.
import crypto from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { open, stat, unlink } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';

const HEADER = 6 + 16 + 12;
const TAG = 16;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const [, , input, output] = process.argv;
const secret = process.env.BACKUP_ENCRYPTION_KEY ?? '';
if (!input || !output) fail('Usage : node scripts/backup-decrypt.mjs <copie.enc> <sortie>');
if (!secret) fail('BACKUP_ENCRYPTION_KEY est absente.');
if (existsSync(output)) fail(`${output} existe déjà : choisissez un autre nom.`);

const { size } = await stat(input);
if (size < HEADER + TAG) fail('Fichier trop court : ce n’est pas une copie chiffrée.');
const fh = await open(input);
const head = Buffer.alloc(HEADER);
const tag = Buffer.alloc(TAG);
await fh.read(head, 0, HEADER, 0);
await fh.read(tag, 0, TAG, size - TAG);
await fh.close();
if (head.subarray(0, 6).toString() !== 'GSENC1') fail('Ce fichier n’est pas une copie chiffrée par l’application.');

const key = crypto.scryptSync(secret, head.subarray(6, 22), 32);
const decipher = crypto.createDecipheriv('aes-256-gcm', key, head.subarray(22, HEADER));
decipher.setAuthTag(tag);
try {
  const body = size === HEADER + TAG ? [] : createReadStream(input, { start: HEADER, end: size - TAG - 1 });
  await pipeline(body, decipher, createWriteStream(output, { flags: 'wx', mode: 0o600 }));
} catch {
  await unlink(output).catch(() => undefined);
  fail('Refusé : mauvaise clé, ou copie abîmée ou modifiée.');
}
console.log(`Copie déchiffrée : ${output}`);
