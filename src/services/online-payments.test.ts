import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeFrom, type Tables } from '../../tests/helpers/fake-db';

/** Payer une seule fois, et ne jamais perdre un paiement réussi (audit, MOYEN-11). */

vi.mock('server-only', () => ({}));

let db: Tables = {};
let refuse: (table: string, op: string) => string | null = () => null;
let invoices = 0;
let status: Record<string, { status: string; total?: number; paymentId?: string }> = {};
let settleError: string | null = null;
const alerts: { title: string }[] = [];

vi.mock('@/lib/env', () => ({ publicEnv: { NEXT_PUBLIC_APP_URL: 'https://ecole.test' } }));
vi.mock('@/features/sms/platform', () => ({ clean: () => ({ pricePerSms: 20 }) }));
vi.mock('./notifications', () => ({
  notifyPermission: async () => {},
  notifyPlatform: async (n: { title: string }) => void alerts.push(n),
}));
vi.mock('@/lib/paydunya', () => ({
  paydunyaConfigured: () => true,
  createInvoice: async () => ({ token: `jeton-${++invoices}`, url: `https://pay.test/${invoices}` }),
  confirmInvoice: async (token: string) => {
    const s = status[token] ?? { status: 'pending' };
    return { status: s.status, total: s.total ?? null, customData: s.paymentId ? { paymentId: s.paymentId } : {}, receiptUrl: null, failReason: null, customer: null, raw: {} };
  },
}));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    from: fakeFrom(() => db, (t, op) => refuse(t, op)),
    rpc: async (name: string, a: { p_payment: string }) => {
      const p = db.payments!.find((x) => x.id === a.p_payment)!;
      if (name === 'billing_settle_online') {
        if (settleError) return { data: null, error: { message: settleError } };
        Object.assign(p, { status: 'PAID', paid_at: new Date().toISOString() });
        return { data: 'R-1', error: null };
      }
      p.status = 'CANCELLED';
      return { data: null, error: null };
    },
  }),
}));

const { startOnlinePayment, checkOnlinePayment, paymentIdForToken, recheckPendingPayments } = await import('./online-payments');

const input = { schoolId: 'A', slug: 'a', userId: 'u1', purpose: 'SUBSCRIPTION' as const, amount: 1000, description: 'x', items: [], moduleIds: ['m1'] };
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

beforeEach(() => {
  db = { payments: [] };
  refuse = () => null;
  invoices = 0;
  status = {};
  settleError = null;
  alerts.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('payer une seule fois', () => {
  it('un second clic rend la même page de paiement', async () => {
    const first = await startOnlinePayment(input);
    expect(await startOnlinePayment(input)).toEqual(first);
    expect(db.payments).toHaveLength(1);
  });

  it('refuse si le paiement précédent vient d’être confirmé', async () => {
    await startOnlinePayment(input);
    status['jeton-1'] = { status: 'completed', total: 1030 };
    await expect(startOnlinePayment(input)).rejects.toThrow(/rien à repayer/);
    expect(db.payments).toHaveLength(1);
  });

  it('un autre choix donne bien une autre facture', async () => {
    await startOnlinePayment(input);
    await startOnlinePayment({ ...input, moduleIds: ['m2'] });
    expect(db.payments).toHaveLength(2);
  });

  it('prévient quand deux personnes ont payé la même chose', async () => {
    await startOnlinePayment(input);
    await startOnlinePayment({ ...input, userId: 'u2' });
    status = { 'jeton-1': { status: 'completed' }, 'jeton-2': { status: 'completed' } };
    for (const p of db.payments!) await checkOnlinePayment(p.id as string);
    expect(alerts.filter((a) => a.title === 'Paiement en double')).toHaveLength(1);
  });
});

describe('ne jamais perdre un paiement', () => {
  it('n’envoie pas payer si le jeton n’a pas pu être enregistré', async () => {
    refuse = (t, op) => (t === 'payments' && op === 'update' ? 'connexion perdue' : null);
    await expect(startOnlinePayment(input)).rejects.toThrow(/non enregistrée/);
  });

  it('retrouve un paiement dont le jeton manque, par la facture', async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    db.payments = [{ id, provider: 'paydunya', status: 'PENDING', provider_reference: null }];
    status['jeton-perdu'] = { status: 'completed', paymentId: id };
    expect(await paymentIdForToken('jeton-perdu')).toBe(id);
    expect(db.payments[0]!.provider_reference).toBe('jeton-perdu');
  });

  it('signale une seule fois un paiement reçu mais refusé chez nous', async () => {
    const { paymentId } = await startOnlinePayment(input);
    status['jeton-1'] = { status: 'completed', total: 5 };
    settleError = 'Montant différent';
    for (let i = 0; i < 2; i++) await expect(checkOnlinePayment(paymentId)).rejects.toThrow(/Montant/);
    // … et ne laisse pas la personne payer une seconde fois.
    await expect(startOnlinePayment(input)).rejects.toThrow(/ne payez pas/);
    expect(alerts.map((a) => a.title)).toEqual(['Paiement à vérifier']);
  });

  it('confirme encore un paiement de cinq jours, et clôt ceux restés sans suite', async () => {
    const p = (id: string, h: number, ref: string | null) => ({ id, provider: 'paydunya', status: 'PENDING', provider_reference: ref, created_at: ago(h) });
    db.payments = [p('tard', 120, 'j-tard'), p('sans-facture', 2, null), p('oublie', 24 * 31, 'j-oublie'), p('en-cours', 1, 'j-cours')];
    status['j-tard'] = { status: 'completed' };
    const now = new Date();
    now.setMinutes(5);
    await recheckPendingPayments(now);
    expect(Object.fromEntries(db.payments.map((x) => [x.id, x.status]))).toEqual({ tard: 'PAID', 'sans-facture': 'CANCELLED', oublie: 'CANCELLED', 'en-cours': 'PENDING' });
  });
});
