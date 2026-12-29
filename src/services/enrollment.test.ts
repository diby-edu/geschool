import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TenantContext } from '@/lib/tenant/context';
import { fakeFrom, type Tables } from '../../tests/helpers/fake-db';

/** Une inscription est complète, ou n'existe pas (audit, MOYEN-03). */

vi.mock('server-only', () => ({}));
let db: Tables = {};
let refuse: (table: string, op: string) => string | null = () => null;
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: fakeFrom(() => db, (t, op) => refuse(t, op)) }) }));
vi.mock('@/services/access-provisioning', () => ({ findOrCreatePhoneAccess: async () => ({ userId: 'u', created: true, deliveryId: null }) }));
vi.mock('@/features/settings/enrollment-policy', () => ({ enrollmentPolicy: async () => ({}), matriculeIsRequired: () => false }));

const { enrollStudent } = await import('./enrollment');
const ctx = { school: { id: 'A', countryCode: 'CI' }, academicYear: { id: 'Y', name: '2026-2027' }, user: { id: 'moi' } } as unknown as TenantContext;
const input = {
  firstName: 'Awa', lastName: 'Koné', gender: null, birthDate: null, matricule: 'MAT1', classId: 'c1',
  guardians: [{ firstName: 'Ali', lastName: 'Koné', phone: '0700000001', relationship: 'FATHER' as const, isPrimaryContact: true }],
};

beforeEach(() => {
  refuse = () => null;
  db = {
    classes: [{ id: 'c1', school_id: 'A', academic_year_id: 'Y' }, { id: 'c2', school_id: 'B', academic_year_id: 'Y' }, { id: 'c3', school_id: 'A', academic_year_id: 'avant' }],
    students: [], student_enrollments: [], guardians: [], student_guardians: [],
  };
});

describe('enrollStudent', () => {
  it('inscrit l’élève avec sa classe et son responsable', async () => {
    await enrollStudent(ctx, input);
    expect([db.students, db.student_enrollments, db.student_guardians].map((t) => t!.length)).toEqual([1, 1, 1]);
  });

  it.each(['c2', 'c3', 'inconnue'])('refuse la classe %s sans rien écrire', async (classId) => {
    await expect(enrollStudent(ctx, { ...input, classId })).rejects.toThrow(/classe/);
    expect(db.students).toHaveLength(0);
  });

  it('refuse un téléphone invalide avant toute écriture', async () => {
    await expect(enrollStudent(ctx, { ...input, guardians: [{ ...input.guardians[0]!, phone: '12' }] })).rejects.toThrow(/Téléphone/);
    expect(db.students).toHaveLength(0);
  });

  it.each(['student_enrollments', 'student_guardians'])('retire la fiche si %s échoue', async (table) => {
    refuse = (t, op) => (t === table && op === 'insert' ? 'panne' : null);
    await expect(enrollStudent(ctx, input)).rejects.toBeTruthy();
    expect(db.students).toHaveLength(0);
  });
});
