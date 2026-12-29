import type { TenantContext } from '@/lib/tenant/context';
import { hasAnyPermission } from '@/lib/permissions';
import type { NavItem } from '@/components/layout/AppShell';
import type { PermissionCode } from '@/lib/permissions';
import type { Space } from '@/lib/permissions/roles';
import type { ModuleKey } from '@/lib/modules';
import { featureEnabled, type FeatureCode } from '@/lib/modules/features';

/**
 * Navigation de l'espace etablissement, filtree par permissions.
 *
 * Regle §77 : on ne liste QUE des pages qui existent reellement et auxquelles
 * l'utilisateur a acces. Chaque entree declare les permissions qui l'ouvrent ;
 * une entree sans permission correspondante n'apparait pas.
 *
 * Le menu ne garde que ce qui sert AU QUOTIDIEN. La configuration (annees,
 * structure, classes, matieres, salles, abonnement, roles, audit…) vit dans la page
 * Parametres (features/settings/hub.ts) : `inHub` masque l'entree du menu de la
 * direction, sans la retirer de l'espace Enseignant (qui n'a pas de Parametres).
 */
type NavDef = {
  path: string;
  label: string;
  any: PermissionCode[];
  section: string;
  icon: ModuleKey;
  inHub?: boolean;
  /** Module vendable : l'entrée disparaît si la plateforme l'a coupé (0070). */
  feature?: FeatureCode;
};

// Sections du design « forêt et ambre » (2026-11-19).
const COMPTES = 'Comptes';
const PEDAGOGIE = 'Pédagogie';
const VIE_SCOLAIRE = 'Vie scolaire';
const AIDE = 'Aide';

const MODULES: NavDef[] = [
  { path: 'personnel', label: 'Personnel', any: ['users.view'], section: COMPTES, icon: 'personnel' },
  { path: 'teachers', label: 'Enseignants', any: ['teachers.view'], section: COMPTES, icon: 'enseignants' },
  { path: 'students', label: 'Élèves', any: ['students.view'], section: COMPTES, icon: 'eleves' },
  { path: 'access', label: 'Gestion des accès', any: ['access_accounts.view'], section: COMPTES, icon: 'acces' },
  // L'abonnement de l'école (modules, paiement en ligne, reçus), demandé dans le menu le 2026-10-28.
  { path: 'facturation', label: 'Abonnement', any: ['billing.view'], section: COMPTES, icon: 'abonnement' },
  // Le Comptable n'a que la paie : sans cette entrée, la page n'était joignable que par son tableau de bord.
  { path: 'teachers/heures', label: 'Heures et paie', any: ['teachers.payroll'], section: COMPTES, icon: 'enseignants' },

  { path: 'schedule', label: 'Emploi du temps', any: ['schedule.view'], section: PEDAGOGIE, icon: 'edt', feature: 'schedule' },
  { path: 'evaluations', label: 'Notes & évaluations', any: ['assessments.view'], section: PEDAGOGIE, icon: 'notes', feature: 'grades' },
  { path: 'bulletins', label: 'Bulletins', any: ['reports.view'], section: PEDAGOGIE, icon: 'bulletins', feature: 'bulletins' },
  // Configuration : accessible depuis Paramètres pour la direction ; l'enseignant garde le Programme.
  { path: 'programme', label: 'Programme', any: ['subjects.view'], section: PEDAGOGIE, icon: 'edt', inHub: true },

  { path: 'attendance', label: 'Présences', any: ['attendance.view', 'attendance.view_all'], section: VIE_SCOLAIRE, icon: 'presences', feature: 'attendance' },
  { path: 'discipline', label: 'Discipline', any: ['discipline.view', 'discipline.create'], section: VIE_SCOLAIRE, icon: 'presences', feature: 'discipline' },
  { path: 'annonces', label: 'Annonces', any: ['announcements.view'], section: VIE_SCOLAIRE, icon: 'annonces', feature: 'announcements' },
  // Lot 5 (0148) : écrire à la plateforme, même pendant une coupure d'abonnement.
  { path: 'plateforme', label: 'Contacter la plateforme', any: ['support.contact'], section: AIDE, icon: 'annonces' },
];

/** Modules qu'ouvre l'espace Enseignant (son menu ne montre pas ceux de la Direction). */
const TEACHER_SPACE_PATHS = new Set(['schedule', 'evaluations', 'attendance', 'bulletins', 'annonces', 'programme', 'discipline']);

export function buildSchoolNav(ctx: TenantContext, space: Space, extra: { headTeacher?: boolean } = {}): NavItem[] {
  const base = `/e/${ctx.school.slug}`;
  const nav: NavItem[] = [{ href: `${base}/dashboard`, label: 'Tableau de bord', icon: 'dashboard' }];

  // Espace Parent : uniquement le suivi de ses enfants — jamais les modules d'un
  // autre role que la personne pourrait cumuler.
  if (space === 'parent') {
    const portail = featureEnabled(ctx.disabledFeatures, 'parent_portal');
    // Mêmes rubriques que les onglets du bas sur téléphone (maquette espace-parent v3).
    if (portail && featureEnabled(ctx.disabledFeatures, 'attendance')) {
      nav.push({ href: `${base}/mes-absences`, label: 'Absences', icon: 'presences' });
    }
    if (portail && featureEnabled(ctx.disabledFeatures, 'grades')) {
      nav.push({ href: `${base}/mes-notes`, label: 'Moyennes', icon: 'notes' });
    }
    if (portail && featureEnabled(ctx.disabledFeatures, 'bulletins')) {
      nav.push({ href: `${base}/mes-bulletins`, label: 'Bulletins', icon: 'bulletins' });
    }
    if (portail) nav.push({ href: `${base}/mon-emploi-du-temps`, label: 'Emploi du temps', icon: 'edt' });
    return nav;
  }

  for (const m of MODULES) {
    if (space === 'teacher' && !TEACHER_SPACE_PATHS.has(m.path)) continue;
    if (space === 'school' && m.inHub) continue;
    if (m.feature && !featureEnabled(ctx.disabledFeatures, m.feature)) continue;
    if (hasAnyPermission(ctx, m.any)) {
      nav.push({ href: `${base}/${m.path}`, label: m.label, section: m.section, icon: m.icon });
    }
  }

  // Le professeur principal d'une classe a son espace : la matrice de SA classe,
  // les signalements, la certification. Visible seulement pour lui.
  if (extra.headTeacher && featureEnabled(ctx.disabledFeatures, 'grades')) {
    // Rangé avec la pédagogie, avant la vie scolaire.
    const pp: NavItem = { href: `${base}/professeur-principal`, label: 'Professeur principal', section: PEDAGOGIE, icon: 'notes' };
    const firstAfter = nav.findIndex((n) => n.section === VIE_SCOLAIRE || n.section === AIDE);
    if (firstAfter === -1) nav.push(pp);
    else nav.splice(firstAfter, 0, pp);
  }

  // Notifications (cloche) et Paramètres (menu de la photo) vivent desormais dans
  // la barre du haut : les repeter ici encombrerait le menu pour rien.
  return nav;
}
