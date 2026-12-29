import { describe, expect, it } from 'vitest';
import { backupsToKeep, filesArchiveOf, isBackupFileName } from './backup-retention';

describe('noms des sauvegardes', () => {
  it('accepte les copies en clair et chiffrées, refuse tout le reste', () => {
    for (const ok of ['geschool-20261229-0200.dump', 'geschool-20261229-0200.dump.enc', 'geschool-20261229-0200-fichiers.tar.gz.enc']) expect(isBackupFileName(ok)).toBe(true);
    for (const no of ['../geschool-20261229-0200.dump', 'geschool-20261229-0200.dump.enc/x', 'supabase-ca.crt', '.env.local']) expect(isBackupFileName(no)).toBe(false);
  });

  it('relie l’archive des fichiers à sa copie, et date une copie chiffrée', () => {
    expect(filesArchiveOf('geschool-20261229-0200.dump.enc')).toBe('geschool-20261229-0200-fichiers.tar.gz.enc');
    const names = Array.from({ length: 9 }, (_, i) => `geschool-2026122${i}-0200.dump.enc`);
    expect(backupsToKeep(names, { daily: 2, weekly: 0, monthly: 0 })).toEqual(new Set([names[8], names[7]]));
  });
});
