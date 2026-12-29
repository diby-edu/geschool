import 'server-only';

import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, stat, unlink, writeFile } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import { Client } from 'pg';
import { createAdminClient } from '@/lib/supabase/admin';
import { serverEnv } from '@/lib/env';
import { DB_CA, dbSsl } from '@/lib/db-ssl';
import { encryptStream } from '@/lib/backup-crypto';
import { backupsToKeep, filesArchiveOf, isBackupFileName } from '@/lib/backup-retention';
import { tarStream, type TarEntry } from '@/lib/tar-stream';

/**
 * Sauvegarde de la base (page Technique, lot A, 0153).
 *
 * L'offre Supabase gratuite ne fait aucune sauvegarde téléchargeable : une
 * donnée effacée par erreur serait perdue. On copie donc toute la base chaque
 * nuit avec `pg_dump` (format « custom », compressé), sur le VPS, hors du
 * dossier du site. On garde les 7 dernières, plus une par semaine (4) et une
 * par mois (6) : environ 6 mois d'historique (lib/backup-retention.ts).
 *
 * Les fichiers (photos…) ne sont pas dans la base : ils partent dans une seconde
 * archive, « -fichiers.tar.gz ». Avec BACKUP_ENCRYPTION_KEY, les deux sont
 * chiffrés au fil de l'eau (« .enc ») ; sans elle, la copie se fait quand même, en
 * clair, et la page Technique le dit : mieux vaut une copie en clair qu'aucune.
 *
 * La restauration ne se fait JAMAIS d'un clic : la base est partagée entre le
 * poste local et la production. Elle suit une procédure écrite (docs/DEPLOYMENT.md).
 */

const PREFIX = 'geschool-';

/** Sur le VPS : /var/www/geschool/backups. Ailleurs (poste de dev) : le dossier temporaire. */
export function backupDir(): string {
  if (process.env.BACKUP_DIR) return process.env.BACKUP_DIR;
  return process.platform === 'linux' ? '/var/www/geschool/backups' : path.join(os.tmpdir(), 'geschool-backups');
}

export const backupsEncrypted = () => serverEnv().BACKUP_ENCRYPTION_KEY.length > 0;

/** Écrit un flux dans un fichier lisible du seul propriétaire, chiffré si la clé est là. */
function store(source: Readable, file: string, gzip = false): Promise<void> {
  const steps = [...(gzip ? [createGzip()] : []), ...(backupsEncrypted() ? [encryptStream(serverEnv().BACKUP_ENCRYPTION_KEY)] : [])];
  return pipeline([source, ...steps, createWriteStream(file, { mode: 0o600 })]);
}

function stamp(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}`;
}

/** Retire le mot de passe d'un message d'erreur de pg_dump. */
const scrub = (text: string) => text.replace(/postgres(ql)?:\/\/[^\s@]+@/gi, 'postgresql://***@').slice(-1500);

async function dump(url: string, file: string): Promise<void> {
  // pg_dump lit le certificat dans un fichier ; public, réécrit à chaque copie.
  const caFile = path.join(path.dirname(file), 'supabase-ca.crt');
  await writeFile(caFile, DB_CA);
  const env = { ...process.env, PGSSLMODE: 'verify-full', PGSSLROOTCERT: caFile };
  // nice : un seul cœur partagé avec dix autres projets, la copie passe après eux.
  // Sans --file, pg_dump écrit sur sa sortie : la copie est chiffrée avant le disque.
  const args = ['--format=custom', '--compress=6', '--no-owner', '--no-privileges', url];
  const child =
    process.platform === 'linux'
      ? spawn('nice', ['-n', '10', 'pg_dump', ...args], { env, stdio: ['ignore', 'pipe', 'pipe'] })
      : spawn('pg_dump', args, { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let stderr = '';
  child.stderr.on('data', (c: Buffer) => (stderr += c.toString()));
  const exit = new Promise<void>((resolve, reject) => {
    child.on('error', (e: NodeJS.ErrnoException) =>
      reject(new Error(e.code === 'ENOENT' ? 'pg_dump est introuvable sur ce serveur.' : e.message)),
    );
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(scrub(stderr) || `pg_dump a échoué (code ${code}).`))));
  });
  const written = store(child.stdout, file).catch((e: unknown) => {
    child.kill(); // disque plein… : inutile de laisser pg_dump continuer
    throw e;
  });
  // Les deux doivent réussir : une copie tronquée ne doit jamais passer pour bonne.
  const [w, x] = await Promise.allSettled([written, exit]);
  if (w.status === 'rejected') throw w.reason;
  if (x.status === 'rejected') throw x.reason;
}

/** Tous les fichiers rangés dans Supabase (photos…), dans une archive : <dossier>/<chemin>. */
async function dumpFiles(url: string, file: string): Promise<number> {
  const db = new Client({ connectionString: url, ssl: dbSsl(), application_name: 'geschool-sauvegarde' });
  await db.connect();
  let list: { bucket_id: string; name: string; updated_at: Date | null }[];
  try {
    list = (await db.query('select bucket_id, name, updated_at from storage.objects order by bucket_id, name')).rows as typeof list;
  } finally {
    await db.end();
  }
  const admin = createAdminClient('platform.monitoring');
  async function* entries(): AsyncGenerator<TarEntry> {
    for (const o of list) {
      const { data, error } = await admin.storage.from(o.bucket_id).download(o.name);
      if (error || !data) {
        // Effacé entre la liste et la copie : rien à garder. Toute autre erreur arrête l'archive.
        const { data: still } = await admin.storage.from(o.bucket_id).exists(o.name);
        if (still === false) continue;
        throw new Error(`fichier illisible dans « ${o.bucket_id} » : ${error?.message ?? 'vide'}`);
      }
      yield { name: `${o.bucket_id}/${o.name}`, data: Buffer.from(await data.arrayBuffer()), mtime: o.updated_at ?? new Date() };
    }
  }
  await store(Readable.from(tarStream(entries())), file, true);
  return list.length;
}

/** Garde les 7 dernières, une par semaine et une par mois ; efface les autres. */
async function prune(dir: string): Promise<void> {
  const files = (await readdir(dir)).filter(isBackupFileName);
  const dumps = files.filter((f) => f.includes('.dump'));
  const keep = backupsToKeep(dumps);
  // L'archive des fichiers vit et disparaît avec la copie de la base du même moment.
  for (const f of dumps) if (keep.has(f)) keep.add(filesArchiveOf(f));
  for (const f of files) if (!keep.has(f)) await unlink(path.join(dir, f)).catch(() => undefined);
}

/** Une sauvegarde déjà en cours (moins de 2 h) : on n'en lance pas une seconde. */
export async function backupRunning(): Promise<boolean> {
  const admin = createAdminClient('platform.monitoring');
  const { data } = await admin
    .from('platform_backups' as never)
    .select('id')
    .eq('status', 'RUNNING')
    .gt('started_at', new Date(Date.now() - 2 * 3_600_000).toISOString())
    .limit(1);
  return ((data ?? []) as unknown[]).length > 0;
}

export async function runBackup(trigger: 'NIGHT' | 'MANUAL'): Promise<{ ok: boolean; fileName: string; sizeBytes: number | null; error?: string }> {
  // La base est partagée avec le poste de développement : une copie lancée
  // d'ici serait notée « échouée » sur la page de la production.
  if (process.platform !== 'linux') return { ok: false, fileName: '', sizeBytes: null, error: 'La sauvegarde se fait sur le VPS, pas sur ce poste.' };
  const admin = createAdminClient('platform.monitoring');
  const dir = backupDir();
  const fileName = `${PREFIX}${stamp(new Date())}.dump${backupsEncrypted() ? '.enc' : ''}`;
  const started = Date.now();

  const { data: row } = await admin
    .from('platform_backups' as never)
    .insert({ trigger, file_name: fileName } as never)
    .select('id')
    .single();
  const id = (row as { id: string } | null)?.id;

  const finish = async (patch: Record<string, unknown>) => {
    if (id) await admin.from('platform_backups' as never).update({ finished_at: new Date().toISOString(), duration_ms: Date.now() - started, ...patch } as never).eq('id', id);
  };

  try {
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, fileName);
    await dump(serverEnv().DATABASE_URL, file);
    const { size } = await stat(file);
    const archive = path.join(dir, filesArchiveOf(fileName));
    try {
      await dumpFiles(serverEnv().DATABASE_URL, archive);
    } catch (e) {
      // La copie de la base est bonne : on la garde, mais l'échec se voit et alerte.
      const error = `La base est copiée, mais pas les fichiers : ${e instanceof Error ? e.message : 'erreur inconnue'}`;
      await unlink(archive).catch(() => undefined);
      await finish({ status: 'FAILED', size_bytes: size, error });
      return { ok: false, fileName, sizeBytes: size, error };
    }
    const total = size + (await stat(archive)).size;
    await finish({ status: 'OK', size_bytes: total });
    await prune(dir);
    return { ok: true, fileName, sizeBytes: total };
  } catch (e) {
    const error = e instanceof Error ? e.message : 'Erreur inconnue';
    await finish({ status: 'FAILED', error });
    await unlink(path.join(dir, fileName)).catch(() => undefined);
    return { ok: false, fileName, sizeBytes: null, error };
  }
}

/** Les fichiers réellement présents sur le disque (une ligne en base ne prouve pas qu'il existe encore). */
export async function backupFilesOnDisk(): Promise<{ name: string; size: number }[]> {
  const dir = backupDir();
  try {
    const names = (await readdir(dir)).filter(isBackupFileName).sort().reverse();
    return Promise.all(names.map(async (name) => ({ name, size: (await stat(path.join(dir, name))).size })));
  } catch {
    return [];
  }
}
