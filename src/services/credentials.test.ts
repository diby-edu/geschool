import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantContext } from '@/lib/tenant/context';
import { fakeFrom, type Tables } from '../../tests/helpers/fake-db';

/**
 * Prise de contrôle de comptes (audit du 2026-12-25) : une ligne d'envoi ou une
 * appartenance fabriquée ne doit jamais faire changer le mot de passe d'autrui,
 * ni l'envoyer à un numéro choisi. Base en mémoire : rien n'est écrit ailleurs.
 */

vi.mock('server-only', () => ({}));

let db: Tables = {};
const passwords: { id: string; password: string }[] = [];
const sent: { to: string; body: string; secret?: string }[] = [];
let smsOk = true;
/** Ce qui s'est passé, dans l'ordre. */
let steps: string[] = [];

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: fakeFrom(() => db),
    auth: {
      admin: {
        updateUserById: async (id: string, p: { password: string }) => {
          steps.push('mot de passe');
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
    steps.push('sms');
    if (!smsOk) return { ok: false, error: 'quota épuisé', permanent: true };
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
  smsOk = true;
  steps = [];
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

describe('SMS qui ne part pas', () => {
  it('laisse l’ancien mot de passe et le dit à l’écran', async () => {
    smsOk = false;
    await expect(resetAndSend(ctx, 'prof')).rejects.toThrow(/quota épuisé.*main propre/);
    expect(passwords).toHaveLength(0);
    expect(db.credential_deliveries![0]!.status).toBe('FAILED');
    expect(db.account_access![0]!.reset_count).toBe(0);
  });

  it('change le mot de passe seulement après l’envoi', async () => {
    await resetAndSend(ctx, 'prof');
    expect(steps).toEqual(['sms', 'mot de passe']);
    expect(db.account_access![0]!.reset_count).toBe(1);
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
