import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantContext } from '@/lib/tenant/context';

/**
 * Prise de contrôle de comptes (audit du 2026-12-25) : une ligne d'envoi ou une
 * appartenance fabriquée ne doit jamais faire changer le mot de passe d'autrui,
 * ni l'envoyer à un numéro choisi. Base en mémoire : rien n'est écrit ailleurs.
 */

vi.mock('server-only', () => ({}));

type Row = Record<string, unknown>;
let db: Record<string, Row[]> = {};
const passwords: { id: string; password: string }[] = [];
const sent: { to: string; body: string; secret?: string }[] = [];

function query(table: string) {
  const filters: ((r: Row) => boolean)[] = [];
  let patch: Row | null = null;
  let added: Row | null = null;
  const run = (): Row[] => {
    if (added) {
      const row = { id: `${table}-${(db[table] ??= []).length + 1}`, attempts: 0, ...added };
      db[table].push(row);
      return [row];
    }
    const rows = (db[table] ?? []).filter((r) => filters.every((f) => f(r)));
    if (patch) rows.forEach((r) => Object.assign(r, patch));
    return rows;
  };
  const q = {
    select: () => q,
    update: (p: Row) => ((patch = p), q),
    insert: (p: Row) => ((added = p), q),
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
    neq: (k: string, v: unknown) => (filters.push((r) => r[k] !== v), q),
    in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
    limit: () => q,
    maybeSingle: async () => ({ data: run()[0] ?? null, error: null }),
    single: async () => ({ data: run()[0] ?? null, error: null }),
    then: (ok: (v: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: run(), error: null }).then(ok),
  };
  return q;
}

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: query,
    auth: {
      admin: {
        updateUserById: async (id: string, p: { password: string }) => {
          passwords.push({ id, password: p.password });
          return { error: null };
        },
      },
    },
  }),
}));
vi.mock('@/lib/sms', () => ({ getSmsProvider: () => ({ name: 'faux' }), generateTempPassword: () => 'ABCD2345' }));
vi.mock('./sms-log', () => ({
  sendAndLog: async (m: { to: string; body: string; secret?: string }) => {
    sent.push(m);
    return { ok: true, id: 'sms', parts: 1, cost: null };
  },
}));
vi.mock('@/features/sms/sender', () => ({ readSender: async () => ({ effective: 'ECOLE', pricePerSms: 0 }) }));
vi.mock('@/lib/audit', () => ({ audit: async () => {} }));
vi.mock('@/lib/permissions', () => ({ requireWritable: () => {} }));

const { processDelivery, revealTemporaryPassword, resetAndSend } = await import('./credentials');
const { assertCanManagePerson, assertCanMoveGuardianLogin } = await import('./person-guard');

const ctx = {
  school: { id: 'A', name: 'École A', shortName: null, loginCode: 'AAA', countryCode: 'CI' },
  user: { id: 'info' },
  isPlatformAdmin: false,
  permissions: new Set(['access_accounts.send', 'access_accounts.reset']),
} as unknown as TenantContext;

function person(id: string, school: string, role: string, permission: string, phone: string) {
  const m = `m-${id}-${school}`;
  db.school_memberships!.push({ id: m, school_id: school, user_id: id });
  db.membership_roles!.push({ membership_id: m, role_id: role, roles: { id: role, code: role } });
  db.role_permissions!.push({ role_id: role, permissions: { code: permission } });
  db.account_access!.push({
    id: `a-${id}-${school}`, school_id: school, user_id: id, login_identifier: phone, login_kind: 'PHONE',
    account_status: 'ACTIVE', activation_status: 'NOT_ACTIVATED', delivery_count: 0, reset_count: 0,
  });
}
const forge = (user: string, recipient: string) =>
  db.credential_deliveries!.push({ id: 'd1', school_id: 'A', user_id: user, recipient, status: 'PENDING', attempts: 0 });

beforeEach(() => {
  db = { school_memberships: [], membership_roles: [], role_permissions: [], account_access: [], credential_deliveries: [], platform_admins: [], access_events: [], users: [] };
  passwords.length = 0;
  sent.length = 0;
  person('prof', 'A', 'TEACHER', 'access_accounts.send', '+2250700000001');
});

describe('envoi des identifiants', () => {
  it('part au numéro de l’accès, jamais à celui écrit sur la ligne d’envoi', async () => {
    forge('prof', '+2250799999999');
    await processDelivery(ctx, 'd1');
    expect(passwords).toHaveLength(1);
    expect(sent[0]!.to).toBe('+2250700000001');
    expect(sent[0]!.secret).toBe(passwords[0]!.password);
    expect(db.credential_deliveries![0]!.status).toBe('SENT');
  });

  it.each([
    ['une personne qui n’est pas de l’école', () => {}],
    ['le fondateur', () => person('cible', 'A', 'SCHOOL_ADMIN', 'x', '+2250700000002')],
    ['une personne aussi membre d’une autre école', () => { person('cible', 'A', 'TEACHER', 'x', '+2250700000002'); person('cible', 'B', 'TEACHER', 'x', '+2250700000002'); }],
    ['un Super Admin rattaché à l’école', () => { person('cible', 'A', 'TEACHER', 'x', '+2250700000002'); db.platform_admins!.push({ user_id: 'cible' }); }],
  ])('refuse %s, sans toucher au mot de passe', async (_n, prepare) => {
    prepare();
    forge('cible', '+2250799999999');
    await expect(processDelivery(ctx, 'd1')).rejects.toThrow();
    expect(passwords).toHaveLength(0);
    expect(sent).toHaveLength(0);
    expect(db.credential_deliveries![0]!.status).toBe('PENDING');
  });
});

describe('remise en main propre et réinitialisation', () => {
  it('refuse une personne d’une autre école rattachée sans fonction', async () => {
    person('cible', 'B', 'SCHOOL_ADMIN', 'x', '+2250700000002');
    db.school_memberships!.push({ id: 'faux', school_id: 'A', user_id: 'cible' });
    db.account_access!.push({ id: 'fa', school_id: 'A', user_id: 'cible', login_identifier: '+2250799999999', login_kind: 'PHONE', account_status: 'ACTIVE' });
    await expect(revealTemporaryPassword(ctx, 'cible')).rejects.toThrow(/autre établissement/);
    await expect(resetAndSend(ctx, 'cible')).rejects.toThrow(/autre établissement/);
    expect(passwords).toHaveLength(0);
  });

  it('remet toujours le mot de passe d’un enseignant de l’école', async () => {
    const r = await revealTemporaryPassword(ctx, 'prof');
    expect(r.password).toBe(passwords[0]!.password);
  });

  it('un Super Admin ne se gère pas depuis une école', async () => {
    db.platform_admins!.push({ user_id: 'prof' });
    await expect(assertCanManagePerson(ctx, 'prof')).rejects.toThrow(/plateforme/);
  });
});

describe('numéro d’un responsable légal', () => {
  it('se corrige pour un simple parent, pas pour un parent qui a plus de droits que l’auteur', async () => {
    person('parent', 'A', 'PARENT', 'children.view', '+2250700000003');
    await expect(assertCanMoveGuardianLogin(ctx, 'parent')).resolves.toBeUndefined();
    person('directeur', 'A', 'DIRECTOR', 'students.delete', '+2250700000004');
    await expect(assertCanMoveGuardianLogin(ctx, 'directeur')).rejects.toThrow();
  });
});
