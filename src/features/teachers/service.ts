import 'server-only';
import { COURSE_HOUR_MINUTES } from '@/features/programme/hours';

import { createClient } from '@/lib/supabase/server';
import type { TenantContext } from '@/lib/tenant/context';
import { requireWritable } from '@/lib/permissions';
import { audit } from '@/lib/audit';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { normalizePhone } from '@/lib/auth/identifier';
import type { TeacherInput } from './schemas';

/**
 * Durée d'une séance dans cet établissement : celle de la grille horaire de
 * l'année active. Faute de grille, une heure pleine. C'est la même règle que
 * pour les volumes du programme — un service se compte en séances, pas en
 * minutes d'horloge.
 */
export async function schoolSessionMinutes(_ctx: TenantContext): Promise<number> {
  // 1 cours = 1 heure (règle de l'établissement) : une séance de service vaut
  // 60 en base, que le créneau dure 55 ou 60 minutes.
  return COURSE_HOUR_MINUTES;
}

/** « 18 séances » -> minutes. Vide ou 0 = aucune borne. */
function sessionsToMinutes(value: number | '' | undefined, sessionMinutes: number): number | null {
  if (value === '' || value === undefined) return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) * sessionMinutes : null;
}

function toRow(ctx: TenantContext, input: TeacherInput, sessionMinutes: number) {
  let phone: string | null = null;
  if (input.phone && input.phone.trim() !== '') {
    phone = normalizePhone(input.phone, ctx.school.countryCode);
    if (!phone) throw new ValidationError('Numéro de téléphone invalide.');
  }
  return {
    staff_number: input.staffNumber,
    first_name: input.firstName,
    last_name: input.lastName,
    gender: input.gender || null,
    birth_date: input.birthDate || null,
    phone_e164: phone,
    email: input.email || null,
    address: input.address || null,
    // Le formulaire ne la saisit plus (déduite des matières cochées) ; l'import
    // peut encore la fournir.
    ...(input.specialty !== undefined ? { specialty: input.specialty || null } : {}),
    employment_type: input.employmentType,
    status: input.status,
    hire_date: input.hireDate || null,
    diploma: input.diploma || null,
    diploma_detail: input.diplomaDetail || null,
    // Le service se saisit en séances ; la base garde des minutes, comme les
    // volumes horaires du programme.
    weekly_minutes_min: sessionsToMinutes(input.minSessions, sessionMinutes),
    weekly_minutes_max: sessionsToMinutes(input.maxSessions, sessionMinutes),
    // Vide = le taux de l'école (paie à l'heure, migration 0116).
    hourly_rate: input.hourlyRate === '' || input.hourlyRate === undefined ? null : Number(input.hourlyRate),
  };
}

export async function createTeacher(ctx: TenantContext, input: TeacherInput): Promise<string> {
  requireWritable(ctx, 'teachers.create');
  const supabase = await createClient();
  const sessionMinutes = await schoolSessionMinutes(ctx);
  const { data, error } = await supabase
    .from('teachers')
    .insert({ school_id: ctx.school.id, ...toRow(ctx, input, sessionMinutes) })
    .select('id')
    .single();
  if (error) {
    if (error.code === '23505') throw new ConflictError('Un enseignant porte déjà ce matricule.');
    throw error;
  }
  await audit(ctx, { action: 'teachers.create', module: 'teachers', entityType: 'teacher', entityId: data.id, after: { ...toRow(ctx, input, sessionMinutes) } });
  return data.id;
}

export async function updateTeacher(ctx: TenantContext, id: string, input: TeacherInput): Promise<void> {
  requireWritable(ctx, 'teachers.update');
  const supabase = await createClient();
  const sessionMinutes = await schoolSessionMinutes(ctx);
  const { data, error } = await supabase
    .from('teachers')
    .update(toRow(ctx, input, sessionMinutes))
    .eq('school_id', ctx.school.id)
    .eq('id', id)
    .is('deleted_at', null)
    .select('id')
    .maybeSingle();
  if (error) {
    if (error.code === '23505') throw new ConflictError('Un enseignant porte déjà ce matricule.');
    throw error;
  }
  if (!data) throw new NotFoundError('Enseignant introuvable.');
  await audit(ctx, { action: 'teachers.update', module: 'teachers', entityType: 'teacher', entityId: id });
}

/**
 * Suppression logique : l'enseignant peut etre reference par des affectations
 * ou des emplois du temps passes. On l'archive (deleted_at, status LEFT) plutot
 * que de le supprimer physiquement — l'historique reste coherent (§13/§56).
 */
export async function archiveTeacher(ctx: TenantContext, id: string): Promise<void> {
  requireWritable(ctx, 'teachers.delete');
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('teachers')
    .update({ deleted_at: new Date().toISOString(), status: 'LEFT' })
    .eq('school_id', ctx.school.id)
    .eq('id', id)
    .is('deleted_at', null)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new NotFoundError('Enseignant introuvable.');
  await audit(ctx, { action: 'teachers.archive', module: 'teachers', entityType: 'teacher', entityId: id });
}

/**
 * Remplace les matières qu'un enseignant sait enseigner. La grille
 * d'affectation les propose en premier pour ces matières.
 */
export async function setTeacherSubjects(ctx: TenantContext, teacherId: string, subjectIds: string[]): Promise<void> {
  const supabase = await createClient();
  const wanted = [...new Set(subjectIds)];
  const del = supabase.from('teacher_subjects').delete().eq('school_id', ctx.school.id).eq('teacher_id', teacherId);
  const { error: delError } = wanted.length > 0 ? await del.not('subject_id', 'in', `(${wanted.join(',')})`) : await del;
  if (delError) throw delError;
  if (wanted.length === 0) return;
  const { error } = await supabase.from('teacher_subjects').upsert(
    wanted.map((subject_id, i) => ({ school_id: ctx.school.id, teacher_id: teacherId, subject_id, is_primary: i === 0 })),
    { onConflict: 'teacher_id,subject_id', ignoreDuplicates: true },
  );
  if (error) throw error;

  // Les matières cochées sont sa spécialité : c'est elle qu'affichent la
  // recherche, les emplois du temps imprimés et le tableau de bord.
  const { data: names } = await supabase.from('subjects').select('name').eq('school_id', ctx.school.id).in('id', wanted).order('name');
  const specialty = (names ?? []).map((n) => n.name).join(', ').slice(0, 120);
  if (specialty) {
    const { error: specError } = await supabase.from('teachers').update({ specialty }).eq('school_id', ctx.school.id).eq('id', teacherId);
    if (specError) throw specError;
  }
}
