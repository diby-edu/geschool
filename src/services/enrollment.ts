import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';
import { normalizePhone } from '@/lib/auth/identifier';
import { findOrCreatePhoneAccess } from '@/services/access-provisioning';
import type { TenantContext } from '@/lib/tenant/context';
import { ConflictError, ValidationError } from '@/lib/errors';
import { enrollmentPolicy, matriculeIsRequired } from '@/features/settings/enrollment-policy';

/**
 * Orchestration d'inscription (docs/ACCESS_MANAGEMENT.md §3). En UNE operation :
 * fiche eleve + matricule -> inscription -> responsables (rechercher-ou-creer)
 * -> comptes Auth -> account_access -> envois d'identifiants en attente.
 * L'eleve n'a pas de compte : seuls ses responsables se connectent.
 *
 * L'utilisateur administratif ne cree jamais le parent separement : ses
 * informations sont saisies dans le dossier et les comptes en decoulent.
 *
 * Utilise le client service_role : creation de comptes Auth, ecriture des
 * account_access. Chaque compte neuf recoit un mot de passe aleatoire jete
 * aussitot (le vrai secret temporaire sera genere a l'envoi, ADR-006) et
 * must_change_password = true.
 */

export type GuardianInput = {
  firstName: string;
  lastName: string;
  phone: string; // format local ou E.164
  relationship: 'FATHER' | 'MOTHER' | 'TUTOR' | 'LEGAL_GUARDIAN' | 'SIBLING' | 'OTHER';
  isPrimaryContact: boolean;
};

export type EnrollInput = {
  firstName: string;
  lastName: string;
  gender: 'M' | 'F' | 'OTHER' | null;
  birthDate: string | null;
  birthPlace?: string | null;
  /**
   * Matricule de l'eleve. Obligatoire quand l'ecole le recoit de l'Etat ; vide,
   * il n'est attribue automatiquement que si le reglage l'y autorise.
   */
  matricule?: string | null;
  classId: string;
  /** L'eleve redouble cette classe. Declare : l'application ne peut pas le deviner. */
  isRepeating?: boolean;
  /** Affecte par l'Etat (true), non affecte (false), non renseigne (null). */
  isStateAssigned?: boolean | null;
  guardians: GuardianInput[];
};

export type EnrollResult = {
  studentId: string;
  matricule: string;
  guardians: { guardianId: string; name: string; accountCreated: boolean; deliveryId: string | null }[];
};

export async function enrollStudent(ctx: TenantContext, input: EnrollInput): Promise<EnrollResult> {
  if (!ctx.academicYear) throw new ValidationError("Activez une année scolaire avant d'inscrire.");
  const admin = createAdminClient('auth.create_user');
  const schoolId = ctx.school.id;
  const yearId = ctx.academicYear.id;

  // Tout ce qui peut être refusé l'est AVANT la première écriture : la classe
  // (de cette école et de cette année) et les numéros des responsables.
  const { data: classe, error: classError } = await admin
    .from('classes')
    .select('id')
    .eq('id', input.classId)
    .eq('school_id', schoolId)
    .eq('academic_year_id', yearId)
    .maybeSingle();
  if (classError) throw classError;
  if (!classe) throw new ValidationError("Cette classe n'existe pas dans l'année en cours de l'établissement.");
  for (const g of input.guardians) {
    if (!normalizePhone(g.phone, ctx.school.countryCode)) throw new ValidationError(`Téléphone invalide pour ${g.firstName} ${g.lastName}.`);
  }

  // L'eleve n'a PAS de compte de connexion : seuls les responsables (et le
  // personnel) se connectent. Sa fiche porte un matricule administratif.

  // Matricule atomique, avec reprise en cas de collision : un matricule
  // preexistant (import, saisie manuelle, jeu de demo) ne doit pas bloquer
  // l'inscription. On avance dans la sequence jusqu'a un numero libre.
  const yearLabel = ctx.academicYear.name.slice(0, 4);
  const imposed = input.matricule?.trim().toUpperCase().replace(/\s+/g, '') || null;
  // Quand l'Etat fournit le matricule, l'application n'en invente jamais : un
  // numero absent est une erreur de saisie, pas une occasion de bricoler.
  if (!imposed && matriculeIsRequired(await enrollmentPolicy(ctx))) {
    throw new ValidationError('Matricule requis : il est attribué par l’État avant l’inscription.');
  }
  let matricule = '';
  let studentId: string | null = null;
  for (let attempt = 0; attempt < 100 && !studentId; attempt++) {
    if (imposed) {
      matricule = imposed;
    } else {
      const { data: seq, error: seqError } = await admin.rpc('next_matricule_seq' as never, {
        p_school: schoolId,
        p_year: yearId,
      } as never);
      if (seqError) throw seqError;
      matricule = `ELV-${yearLabel}-${String(seq).padStart(6, '0')}`;
    }

    const { data: student, error: studentError } = await admin
      .from('students')
      .insert({
        school_id: schoolId,
        matricule,
        first_name: input.firstName,
        last_name: input.lastName,
        gender: input.gender,
        birth_date: input.birthDate,
        birth_place: input.birthPlace || null,
        is_state_assigned: input.isStateAssigned ?? null,
        status: 'ACTIVE',
        created_by: ctx.user.id,
      })
      .select('id')
      .single();

    if (!studentError) {
      studentId = student.id;
    } else if (studentError.code === '23505') {
      // Matricule impose (import) deja pris : on ne l'invente pas a sa place.
      if (imposed) throw new ConflictError(`Le matricule ${imposed} est déjà utilisé.`);
      continue; // matricule deja pris : on prend le suivant
    } else {
      throw studentError;
    }
  }
  if (!studentId) throw new ValidationError("Impossible d'attribuer un matricule libre.");

  // 2 et 3 : tout ou rien. Une étape en échec retire la fiche de l'élève (et,
  // par cascade, son inscription et ses liens) : jamais d'élève sans classe.
  // Un compte de responsable déjà créé reste ; il sera retrouvé par son numéro.
  const guardians: EnrollResult['guardians'] = [];
  try {
    // 2. Inscription dans la classe
    const { error: enrollError } = await admin.from('student_enrollments').insert({
      school_id: schoolId,
      student_id: studentId,
      academic_year_id: yearId,
      class_id: input.classId,
      is_repeating: input.isRepeating ?? false,
      status: 'ENROLLED',
    });
    if (enrollError) throw enrollError;

    // 3. Responsables : rechercher-ou-creer sur (school, phone) — additif §4
    for (const g of input.guardians) {
      // (L'envoi d'identifiants EN ATTENTE d'un compte neuf est cree par le service d'acces.)
      guardians.push(await attachGuardian(ctx, studentId, g));
    }
  } catch (error) {
    const { error: undoError } = await admin.from('students').delete().eq('id', studentId).eq('school_id', schoolId);
    if (undoError) console.error('[inscription] fiche incomplète non retirée', studentId, undoError.message);
    throw error;
  }

  return {
    studentId,
    matricule,
    guardians,
  };
}

/** Marque du message qui fait apparaître la case « C'est la même personne ». */
export const SAME_PERSON_MARK = 'Est-ce la même personne ?';

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/gi, '')
    .toLowerCase();

/**
 * Avant d'inscrire (remarque du 01/11) : un numéro déjà pris par un tuteur au
 * nom différent rattacherait l'enfant à cette autre personne ; un même nom avec
 * un autre numéro crée sans doute un doublon. On le dit, et on attend que
 * l'école confirme. Renvoie le message à afficher, ou null.
 */
export async function guardianDoubts(ctx: TenantContext, guardians: GuardianInput[]): Promise<string | null> {
  if (guardians.length === 0) return null;
  const admin = createAdminClient('auth.create_user');
  const doubts: string[] = [];
  for (const g of guardians) {
    const phone = normalizePhone(g.phone, ctx.school.countryCode);
    if (!phone) continue; // le contrôle du numéro le signalera
    const name = fold(`${g.lastName}${g.firstName}`);
    const { data: byPhone } = await admin
      .from('guardians')
      .select('first_name, last_name')
      .eq('school_id', ctx.school.id)
      .eq('phone_e164', phone)
      .maybeSingle();
    if (byPhone) {
      if (name && fold(`${byPhone.last_name}${byPhone.first_name}`) !== name) {
        doubts.push(
          `Le numéro ${g.phone} est déjà celui de ${byPhone.last_name.toUpperCase()} ${byPhone.first_name} : l'élève lui sera rattaché.`,
        );
      }
      continue;
    }
    if (!g.lastName || !g.firstName) continue;
    const { data: byName } = await admin
      .from('guardians')
      .select('first_name, last_name, phone_display, phone_e164')
      .eq('school_id', ctx.school.id)
      .ilike('last_name', g.lastName)
      .ilike('first_name', g.firstName)
      .limit(1);
    const twin = byName?.[0];
    if (twin) {
      doubts.push(
        `${twin.last_name.toUpperCase()} ${twin.first_name} est déjà enregistré(e) avec le numéro ${twin.phone_display ?? twin.phone_e164} : un second numéro créerait un deuxième compte.`,
      );
    }
  }
  return doubts.length === 0
    ? null
    : `${doubts.join(' ')} ${SAME_PERSON_MARK} Si oui, cochez la case ci-dessous et enregistrez à nouveau ; sinon, corrigez le numéro.`;
}

/**
 * Rattache un responsable a un eleve : le retrouve par son telephone dans
 * l'ecole, ou le cree avec son acces (compte Parent). Le lien est idempotent.
 * Sert a l'inscription et a l'ajout d'un responsable depuis la fiche de l'eleve.
 */
export async function attachGuardian(
  ctx: TenantContext,
  studentId: string,
  g: GuardianInput,
): Promise<EnrollResult['guardians'][number]> {
  const admin = createAdminClient('auth.create_user');
  const schoolId = ctx.school.id;
  const phone = normalizePhone(g.phone, ctx.school.countryCode);
  if (!phone) throw new ValidationError(`Téléphone invalide pour ${g.firstName} ${g.lastName}.`);

  const { data: existing } = await admin
    .from('guardians')
    .select('id, user_id')
    .eq('school_id', schoolId)
    .eq('phone_e164', phone)
    .maybeSingle();

  let guardianId: string;
  let accountCreated = false;
  let deliveryId: string | null = null;

  if (existing) {
    guardianId = existing.id;
  } else {
    // Le numero a peut-etre deja un acces dans l'ecole (un enseignant qui
    // devient parent) : on lui ajoute le role Parent au lieu de creer un
    // second compte, que la base refuserait.
    const access = await findOrCreatePhoneAccess(ctx, {
      phone,
      firstName: g.firstName,
      lastName: g.lastName,
      role: 'PARENT',
      subjectKind: 'GUARDIAN',
    });
    const { data: newGuardian, error: guardianError } = await admin
      .from('guardians')
      .insert({
        school_id: schoolId,
        user_id: access.userId,
        first_name: g.firstName,
        last_name: g.lastName,
        phone_e164: phone,
        status: 'ACTIVE',
        created_by: ctx.user.id,
      })
      .select('id')
      .single();
    if (guardianError) throw guardianError;
    guardianId = newGuardian.id;
    accountCreated = access.created;
    deliveryId = access.deliveryId;
  }

  // Relation eleve <-> responsable (idempotente)
  const { error: linkError } = await admin.from('student_guardians').upsert(
    {
      school_id: schoolId,
      student_id: studentId,
      guardian_id: guardianId,
      relationship: g.relationship,
      is_primary_contact: g.isPrimaryContact,
    },
    { onConflict: 'student_id,guardian_id' },
  );
  if (linkError) throw linkError;
  return { guardianId, name: `${g.firstName} ${g.lastName}`, accountCreated, deliveryId };
}
