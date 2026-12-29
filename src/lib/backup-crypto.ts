import crypto from 'node:crypto';
import { Transform } from 'node:stream';

/**
 * Chiffrement d'une sauvegarde (AES-256-GCM), au fil de l'eau : la copie en clair
 * ne touche jamais le disque. Fichier = « GSENC1 » + sel (16) + vecteur (12) +
 * données + sceau (16). Le sceau rend toute modification détectable.
 *
 * Déchiffrer : scripts/backup-decrypt.mjs, autonome, car une restauration se fait
 * justement quand l'application ne marche plus. Les deux DOIVENT rester d'accord
 * (backup-crypto.test.ts le vérifie).
 */
export const MAGIC = Buffer.from('GSENC1');
export const MIN_KEY_LENGTH = 32;

export function encryptStream(secret: string): Transform {
  if (secret.length < MIN_KEY_LENGTH) throw new Error(`La clé des sauvegardes est trop courte (${MIN_KEY_LENGTH} caractères au moins).`);
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', crypto.scryptSync(secret, salt, 32), iv);
  let started = false;
  const begin = (t: Transform) => {
    if (started) return;
    started = true;
    t.push(Buffer.concat([MAGIC, salt, iv]));
  };
  return new Transform({
    transform(chunk: Buffer, _enc, done) {
      begin(this);
      this.push(cipher.update(chunk));
      done();
    },
    flush(done) {
      begin(this);
      this.push(cipher.final());
      this.push(cipher.getAuthTag());
      done();
    },
  });
}
