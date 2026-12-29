import type { Metadata } from 'next';
import Link from 'next/link';
import { getTenantContext } from '@/lib/tenant/context';
import { requirePageAccess, requireFeature } from '@/lib/permissions/guard';
import { hasPermission } from '@/lib/permissions';
import { listClasses, listPeriods } from '@/features/evaluations/refs';
import { periodsForTrack } from '@/features/academic-years/periods-by-track';
import { listBulletins, bulletinStateLabel } from '@/features/bulletins/queries';
import { ClassVerificationCard } from '@/features/grading/components/ClassVerificationCard';
import { loadClassVerification } from '@/features/grading/head-teacher';
import { canSeeMatrix } from '@/features/reporting/matrix';
import {
  generateBulletinsAction,
  validateBulletinsAction,
  signBulletinsAction,
  publishBulletinsAction,
  unpublishBulletinsAction,
  unlockBulletinsAction,
} from '@/features/bulletins/actions';
import { PageHeader, EmptyState } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { UnlockForm } from '@/features/bulletins/components/UnlockForm';
import { SimpleSubmit } from '@/components/ui/simple-submit';

export const metadata: Metadata = { title: 'Bulletins' };

export default async function BulletinsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getTenantContext(slug);
  requirePageAccess(ctx, 'reports.view');
  requireFeature(ctx, 'bulletins');
  const base = `/e/${slug}/bulletins`;

  if (!ctx.academicYear) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title="Bulletins" />
        <EmptyState title="Aucune année active" hint="Activez une année scolaire d'abord." action={{ href: `/e/${slug}/academic-years`, label: 'Gérer les années scolaires' }} />
      </div>
    );
  }
  const yearId = ctx.academicYear.id;
  const [classes, periods] = await Promise.all([listClasses(ctx, yearId), listPeriods(ctx, yearId)]);

  const classId = typeof sp.class === 'string' ? sp.class : '';
  // Un bulletin ne mélange jamais deux ordres d'enseignement : la classe choisie
  // commande le découpage (trimestres du général, semestres du technique et du
  // professionnel). Une période d'un autre ordre est ignorée.
  const chosenClass = classes.find((c) => c.id === classId);
  const shownPeriods = chosenClass ? periodsForTrack(periods, chosenClass.track) : periods;
  const askedPeriod = typeof sp.period === 'string' ? sp.period : '';
  const periodId = shownPeriods.some((p) => p.id === askedPeriod) ? askedPeriod : '';
  const bulletins = classId && periodId ? await listBulletins(ctx, classId, periodId) : [];

  const canGenerate = hasPermission(ctx, 'reports.generate');
  // La classe a-t-elle été vérifiée par son professeur principal ? (0111)
  const [verification, matrixAllowed] =
    classId && periodId
      ? await Promise.all([loadClassVerification(ctx, classId, periodId), canSeeMatrix(ctx, classId)])
      : [null, false];
  const canValidate = hasPermission(ctx, 'reports.validate');
  const canPublish = hasPermission(ctx, 'reports.publish');
  const canSign = hasPermission(ctx, 'reports.sign');
  const canPrint = hasPermission(ctx, 'reports.print');
  const canTemplate = hasPermission(ctx, 'reports.manage_template');
  const anyPublished = bulletins.some((b) => b.status === 'PUBLISHED');
  const anyGenerated = bulletins.some((b) => b.status === 'GENERATED');
  const anyToSign = bulletins.some((b) => b.status === 'VALIDATED' && !b.signed);
  const anyReadyToPublish = bulletins.some((b) => b.status === 'VALIDATED' && b.signed);
  const canUnlock = hasPermission(ctx, 'reports.unlock');
  const verrouilles = bulletins.filter((b) => b.status === 'VALIDATED' || b.status === 'PUBLISHED').length;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {sp.generated !== undefined ? <Alert tone="success">{sp.generated} bulletin(s) généré(s).</Alert> : null}
      {sp.validated !== undefined ? <Alert tone="success">{sp.validated} bulletin(s) validé(s).</Alert> : null}
      {sp.signed !== undefined ? <Alert tone="success">{sp.signed} bulletin(s) signé(s) : ils peuvent maintenant être publiés.</Alert> : null}
      {sp.published !== undefined ? <Alert tone="success">{sp.published} bulletin(s) publié(s).</Alert> : null}
      {sp.unpublished !== undefined ? <Alert tone="info">{sp.unpublished} bulletin(s) dépublié(s).</Alert> : null}

      <PageHeader
        title="Bulletins"
        description={`Année ${ctx.academicYear.name}`}
        action={
          canPrint ? (
            <Link href={`${base}/imprimer${periodId ? `?period=${periodId}` : ''}`}>
              <Button variant="secondary" size="sm">
                Télécharger plusieurs classes
              </Button>
            </Link>
          ) : undefined
        }
      />

      <Card>
        <CardContent>
          <form method="get" className="flex flex-wrap items-end gap-3">
            <div>
              <label htmlFor="class" className="mb-1 block text-sm font-medium">Classe</label>
              <select id="class" name="class" defaultValue={classId} className="h-10 rounded-[--radius-card] border bg-[color:var(--surface)] px-3 text-sm">
                <option value="">—</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="period" className="mb-1 block text-sm font-medium">Période</label>
              <select id="period" name="period" defaultValue={periodId} className="h-10 rounded-[--radius-card] border bg-[color:var(--surface)] px-3 text-sm">
                <option value="">—</option>
                {shownPeriods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <Button type="submit" variant="secondary" size="sm">Afficher</Button>
          </form>
        </CardContent>
      </Card>

      {classId && periodId ? (
        <>
          {sp.unlocked ? (
            <Alert tone="success">Classe déverrouillée : le professeur principal devra la certifier de nouveau.</Alert>
          ) : null}
          {/* La classe a-t-elle été vérifiée par son professeur principal ? */}
          {verification ? (
            <ClassVerificationCard ctx={ctx} slug={slug} classId={classId} periodId={periodId} v={verification} matrix={matrixAllowed} />
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            {canGenerate ? (
              <SimpleSubmit
                action={generateBulletinsAction.bind(null, slug, classId, periodId)}
                label={bulletins.length > 0 ? 'Régénérer' : 'Générer les bulletins'}
                small
              />
            ) : null}
            {canValidate && anyGenerated ? (
              <SimpleSubmit action={validateBulletinsAction.bind(null, slug, classId, periodId)} label="Valider (conseil)" small />
            ) : null}
            {canSign && anyToSign ? (
              <SimpleSubmit action={signBulletinsAction.bind(null, slug, classId, periodId)} label="Signer les bulletins validés" small />
            ) : null}
            {canPublish && anyReadyToPublish ? (
              <SimpleSubmit action={publishBulletinsAction.bind(null, slug, classId, periodId)} label="Publier les bulletins signés" small />
            ) : null}
            {canPublish && anyPublished ? (
              <SimpleSubmit action={unpublishBulletinsAction.bind(null, slug, classId, periodId)} label="Dépublier" small />
            ) : null}
            {canPrint && bulletins.length > 0 ? (
              <Link href={`${base}/imprimer?class=${classId}&period=${periodId}`}>
                <Button variant="secondary" size="sm">
                  Éditer le PDF de la classe
                </Button>
              </Link>
            ) : null}
            {canTemplate ? (
              <Link href={`${base}/modele`}>
                <Button variant="ghost" size="sm">
                  Modèle de bulletin
                </Button>
              </Link>
            ) : null}
            {canUnlock && verrouilles > 0 ? (
              <UnlockForm
                action={unlockBulletinsAction.bind(null, slug, classId, periodId)}
                published={bulletins.filter((b) => b.status === 'PUBLISHED').length}
              />
            ) : null}
          </div>

          {bulletins.length === 0 ? (
            <EmptyState title="Aucun bulletin" hint="Générez les bulletins pour cette classe et cette période." />
          ) : (
            <div className="overflow-x-auto rounded-[--radius-card] border">
              <table className="w-full text-sm">
                <thead className="bg-[color:var(--muted)] text-left text-xs uppercase tracking-wide text-[color:var(--muted-foreground)]">
                  <tr>
                    <th className="px-3 py-2 w-16 text-center">Rang</th>
                    <th className="px-3 py-2">Matricule</th>
                    <th className="px-3 py-2">Élève</th>
                    <th className="px-3 py-2 text-right">Moyenne</th>
                    <th className="px-3 py-2">État</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {bulletins.map((b) => (
                    <tr key={b.id} className="border-t">
                      <td className="px-3 py-2 text-center font-medium">{b.rank ?? '—'}</td>
                      <td className="px-3 py-2 font-mono text-xs text-[color:var(--muted-foreground)]">{b.matricule}</td>
                      <td className="px-3 py-2">{b.student}</td>
                      <td className="px-3 py-2 text-right font-medium">{b.general_average != null ? b.general_average.toFixed(2).replace('.', ',') : '—'}</td>
                      <td className="px-3 py-2">{bulletinStateLabel(b.status, b.signed)}</td>
                      <td className="px-3 py-2 text-right">
                        <Link href={`${base}/${b.id}`} className="text-sm text-[color:var(--color-brand-ink)] hover:underline">Voir</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-[color:var(--muted-foreground)]">Choisissez une classe et une période.</p>
      )}
    </div>
  );
}
