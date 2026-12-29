'use server';

import { redirect } from 'next/navigation';
import { getTenantContext } from '@/lib/tenant/context';
import { requireWritable } from '@/lib/permissions';
import { createClient } from '@/lib/supabase/server';
import { runFormAction, type FormState } from '@/lib/forms';
import { assertSent, processDelivery, resendCredentials, resetAndSend } from '@/services/credentials';
import { suspendAccess, reactivateAccess } from '@/services/access-status';
import { unlockAccount } from '@/services/account-unlock';
import { changeLoginIdentifier, signOutEverywhere } from '@/services/account-login';
import { audit } from '@/lib/audit';
import { AuthorizationError, NotFoundError, ValidationError } from '@/lib/errors';
import { readSenderForSchool, readConfirmThreshold } from '@/features/sms/platform';

/**
 * Où revenir après l'action : la page d'où elle part (champ « back », par ex.
 * la liste du Personnel), sinon Gestion des accès. Seulement une page de cette
 * école : jamais une adresse venue d'ailleurs.
 */
function backTo(fd: FormData, slug: string, flag: string): string {
  const b = String(fd.get('back') ?? '');
  const base = b.startsWith(`/e/${slug}/`) && !b.includes('//') ? b : `/e/${slug}/access`;
  return `${base}${base.includes('?') ? '&' : '?'}${flag}=1`;
}

/**
 * Envoie l'identifiant en attente d'un compte. Traitement synchrone : sur le
 * VPS a un vCPU (ADR-014), un envoi unitaire est immediat ; l'envoi groupe
 * borne le nombre traite par requete. Le secret est genere a l'envoi (ADR-006).
 */
export async function sendAction(slug: string, userId: string, _p: FormState, fd: FormData): Promise<FormState> {
  return runFormAction(async () => {
    const ctx = await getTenantContext(slug);
    requireWritable(ctx, 'access_accounts.send');
    const supabase = await createClient();
    const { data: delivery } = await supabase
      .from('credential_deliveries')
      .select('id')
      .eq('school_id', ctx.school.id)
      .eq('user_id', userId)
      .in('status', ['PENDING', 'FAILED'])
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (delivery) assertSent(await processDelivery(ctx, delivery.id));
    redirect(backTo(fd, slug, 'sent'));
  });
}

export async function resetAction(slug: string, userId: string, _p: FormState, fd: FormData): Promise<FormState> {
  return runFormAction(async () => {
    const ctx = await getTenantContext(slug);
    requireWritable(ctx, 'access_accounts.reset');
    await resetAndSend(ctx, userId);
    await audit(ctx, { action: 'access.reset', module: 'access', entityType: 'user', entityId: userId });
    redirect(backTo(fd, slug, 'reset'));
  });
}

/**
 * Envoi groupe des identifiants en attente. Borne a 50 par requete pour ne pas
 * saturer le vCPU ni bloquer le navigateur ; le reste se traite au clic suivant.
 *
 * Un SMS se paie. Au-dela du montant fixe par l'editeur, l'envoi demande une
 * confirmation explicite : cliquer « envoyer » ne doit pas engager cinquante
 * mille francs sans qu'on l'ait vu passer.
 */
export async function bulkSendAction(slug: string, _p: FormState, fd: FormData): Promise<FormState> {
  return runFormAction(async () => {
    const ctx = await getTenantContext(slug);
    requireWritable(ctx, 'access_accounts.bulk_send');
    const supabase = await createClient();
    const { data: pending } = await supabase
      .from('credential_deliveries')
      .select('id')
      .eq('school_id', ctx.school.id)
      .in('status', ['PENDING', 'FAILED'])
      .order('created_at', { ascending: true })
      .limit(50);

    const nombre = pending?.length ?? 0;
    if (nombre === 0) redirect(`/e/${slug}/access?bulk=0`);

    const { estimate, confirmAbove, pricePerSms } = await estimateBulkCost(nombre);
    if (confirmAbove > 0 && estimate > confirmAbove && fd.get('confirmCost') !== 'oui') {
      throw new ValidationError(
        `Cet envoi coûtera environ ${estimate.toLocaleString('fr-FR')} ` +
          `(${nombre} message(s) à ${pricePerSms}). Confirmez pour lancer l’envoi.`,
      );
    }

    // Une personne que l'auteur ne peut pas gérer est passée, sans bloquer les autres.
    let traites = 0;
    for (const d of pending ?? []) {
      try {
        if ((await processDelivery(ctx, d.id)).sent) traites++;
      } catch (error) {
        if (!(error instanceof AuthorizationError || error instanceof NotFoundError)) throw error;
      }
    }
    await audit(ctx, { action: 'access.bulk_send', module: 'access', after: { count: traites, refused: nombre - traites, estimate } });
    redirect(`/e/${slug}/access?bulk=${traites}`);
  });
}

/**
 * Ce que coûtera l'envoi groupé.
 *
 * Estimation volontairement SIMPLE : un message par destinataire, au prix
 * unitaire. Le texte est nettoyé avant de partir, donc un SMS par personne
 * dans l'immense majorité des cas — et une estimation basse vaut mieux qu'une
 * promesse fausse dans l'autre sens.
 */
// Pas exportée : ce fichier est « use server », tout export y est appelable par n'importe qui.
async function estimateBulkCost(
  count: number,
): Promise<{ estimate: number; confirmAbove: number; pricePerSms: number }> {
  const { pricePerSms } = await readSenderForSchool();
  const seuil = await readConfirmThreshold();
  return { estimate: Math.round(pricePerSms * count), confirmAbove: seuil, pricePerSms };
}

export async function suspendAction(slug: string, userId: string, _p: FormState, _fd: FormData): Promise<FormState> {
  return runFormAction(async () => {
    const ctx = await getTenantContext(slug);
    await suspendAccess(ctx, userId);
    redirect(`/e/${slug}/access?suspended=1`);
  });
}

export async function reactivateAction(slug: string, userId: string, _p: FormState, _fd: FormData): Promise<FormState> {
  return runFormAction(async () => {
    const ctx = await getTenantContext(slug);
    await reactivateAccess(ctx, userId);
    redirect(`/e/${slug}/access?reactivated=1`);
  });
}

/** Renvoie les identifiants d'un acces pas encore active (nouveau mot de passe temporaire). */
export async function resendAction(slug: string, userId: string, _p: FormState, fd: FormData): Promise<FormState> {
  return runFormAction(async () => {
    const ctx = await getTenantContext(slug);
    requireWritable(ctx, 'access_accounts.resend');
    await resendCredentials(ctx, userId);
    await audit(ctx, { action: 'access.resend', module: 'access', entityType: 'user', entityId: userId });
    redirect(backTo(fd, slug, 'resent'));
  });
}

/** Débloque un compte après des essais ratés (droit access_accounts.unlock). */
export async function unlockAction(slug: string, userId: string, _p: FormState, _fd: FormData): Promise<FormState> {
  return runFormAction(async () => {
    const ctx = await getTenantContext(slug);
    await unlockAccount(ctx, userId);
    redirect(`/e/${slug}/access?unlocked=1`);
  });
}

/** Corrige le numéro ou l'e-mail de connexion (droit access_accounts.change_login). */
export async function changeLoginAction(slug: string, userId: string, _p: FormState, fd: FormData): Promise<FormState> {
  return runFormAction(async () => {
    const ctx = await getTenantContext(slug);
    await changeLoginIdentifier(ctx, userId, String(fd.get('identifier') ?? ''));
    redirect(backTo(fd, slug, 'login_changed'));
  });
}

/** Ferme toutes les connexions d'une personne (droit access_accounts.sign_out). */
export async function signOutEverywhereAction(slug: string, userId: string, _p: FormState, _fd: FormData): Promise<FormState> {
  return runFormAction(async () => {
    const ctx = await getTenantContext(slug);
    await signOutEverywhere(ctx, userId);
    redirect(`/e/${slug}/access?signed_out=1`);
  });
}
