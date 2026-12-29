import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createWriteStream, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { afterAll, describe, expect, it } from 'vitest';
import { encryptStream } from './backup-crypto';
import { tarStream } from './tar-stream';

const dir = mkdtempSync(path.join(os.tmpdir(), 'gs-crypto-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const at = (n: string) => path.join(dir, n);
const KEY = 'cle-de-test-uniquement-0123456789abcdef';

const decrypt = (input: string, output: string, key = KEY) =>
  execFileSync(process.execPath, ['scripts/backup-decrypt.mjs', input, output], { env: { ...process.env, BACKUP_ENCRYPTION_KEY: key }, stdio: 'pipe' });

describe('sauvegarde chiffrée', () => {
  it('se relit à l’identique avec le script autonome, et seulement avec la bonne clé', async () => {
    const plain = Buffer.concat([Buffer.from('NOM-ELEVE-VISIBLE'), randomBytes(300_000)]);
    await pipeline(Readable.from([plain.subarray(0, 70_001), plain.subarray(70_001)]), encryptStream(KEY), createWriteStream(at('a.enc')));
    expect(readFileSync(at('a.enc')).includes('NOM-ELEVE-VISIBLE')).toBe(false);

    decrypt(at('a.enc'), at('a.out'));
    expect(readFileSync(at('a.out')).equals(plain)).toBe(true);

    expect(() => decrypt(at('a.enc'), at('b.out'), `${KEY}x`)).toThrow();
    expect(existsSync(at('b.out'))).toBe(false);

    const altered = readFileSync(at('a.enc'));
    altered[1000]! ^= 1;
    writeFileSync(at('c.enc'), altered);
    expect(() => decrypt(at('c.enc'), at('c.out'))).toThrow();
    expect(existsSync(at('c.out'))).toBe(false);
  });

  it('refuse une clé trop courte', () => {
    expect(() => encryptStream('court')).toThrow(/trop courte/);
  });
});

describe('archive des fichiers', () => {
  it('se lit avec tar, noms longs et accents compris', async () => {
    const long = `avatars/${'a'.repeat(36)}/${'b'.repeat(36)}/${'c'.repeat(36)}/photo.jpg`;
    await pipeline(
      Readable.from(tarStream([{ name: 'avatars/élève.jpg', data: Buffer.from('un') }, { name: long, data: Buffer.alloc(1025, 7) }, { name: 'vide', data: Buffer.alloc(0) }])),
      createWriteStream(at('f.tar')),
    );
    // Nom relatif : « C:\\… » serait pris pour une machine distante par certains tar.
    execFileSync('tar', ['-xf', 'f.tar'], { cwd: dir });
    expect(readFileSync(path.join(dir, ...long.split('/'))).equals(Buffer.alloc(1025, 7))).toBe(true);
    expect(readFileSync(at('vide')).length).toBe(0);
  });
});
