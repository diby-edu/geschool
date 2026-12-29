import type { Metadata } from 'next';
import Link from 'next/link';
import { getTenantContext } from '@/lib/tenant/context';
import { requirePageAccess, requireFeature } from '@/lib/permissions/guard';
import { hasPermission } from '@/lib/permissions';
import { getConfig, listCyclesOverview } from '@/features/schedule/config';
import { listVersions } from '@/features/schedule/versions';
import { getMyWeeklySchedule } from '@/features/schedule/my-schedule';
import { createVersionAction, deleteVersionAction } from '@/features/schedule/actions';
import { MyWeekSchedule } from '@/features/schedule/components/MyWeekSchedule';
import { PageHeader, EmptyState } from '@/components/layout/PageHeader';
import { Flash } from '@/components/ui/flash';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SimpleSubmit } from '@/components/ui/simple-submit';
import { ConfirmSubmit } from '@/components/ui/confirm-submit';

export const metadata: Metadata = { title: 'Emploi du temps' };

const STATUS: Record<string, string> = { DRAFT: 'Brouillon', VALIDATED: 'Valide', PUBLISHED: 'Publie', ARCHIVED: 'Archive' };

export default async function SchedulePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getTenantContext(slug);
  requirePageAccess(ctx, 'schedule.view');
  requireFeature(ctx, 'schedule');
  const base = `/e/${slug}/schedule`;

  // Enseignant sans droit de gestion : une vue globale, hebdomadaire, sans
  // selection de classe (cahier des charges tableau de bord enseignant §2) —
  // jamais l'ecran de gestion des versions, reserve a qui peut le configurer.
  const isPlainTeacher =
    !hasPermission(ctx, 'schedule.manage_configuration') &&
    !hasPermission(ctx, 'schedule.create') &&
    (ctx.membership?.roles ?? []).includes('TEACHER');

  if (isPlainTeacher) {
    const slots = await getMyWeeklySchedule(ctx);
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <PageHeader
          title="Mon emploi du temps"
          {...(ctx.academicYear ? { description: `Année ${ctx.academicYear.name}` } : {})}
          action={
            <Link href={`${base}/imprimer`}>
              <Button variant="secondary">Télécharger (PDF)</Button>
            </Link>
          }
        />
        <MyWeekSchedule slots={slots} />
      </div>
    );
  }

  if (!ctx.academicYear) {
    return (
      <div className="mx-auto max-w-3xl">
        <PageHeader title="Emploi du temps" />
        <EmptyState title="Aucune année active" hint="Activez une année scolaire d'abord." action={{ href: `/e/${slug}/academic-years`, label: 'Gérer les années scolaires' }} />
      </div>
    );
  }

  const config = await getConfig(ctx, ctx.academicYear.id);
  const cyclesOverview = await listCyclesOverview(ctx, ctx.academicYear.id);
  // Un etablissement entierement decoupe en cycles (§ decision "pause par
  // cycle") n'a jamais de grille par defaut : ne pas masquer les versions et
  // la generation pour autant, cf. generate/page.tsx.
  const hasAnyGrid = config !== null || cyclesOverview.some((c) => c.configId);
  const versions = hasAnyGrid ? await listVersions(ctx, ctx.academicYear.id) : [];
  const canConfig = hasPermission(ctx, 'schedule.manage_configuration');
  const canCreate = hasPermission(ctx, 'schedule.create');
  const canGenerate = hasPermission(ctx, 'schedule.generate');

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Flash searchParams={sp} />
      {sp.configured === '1' ? <Alert tone="success">Grille horaire enregistrée.</Alert> : null}
      <PageHeader
        title="Emploi du temps"
        description={`Année ${ctx.academicYear.name}`}
        action={
          <div className="flex items-center gap-2">
            {hasAnyGrid && canGenerate ? (
              <Link href={`${base}/generate`}>
                <Button>Générer automatiquement</Button>
              </Link>
            ) : null}
            {hasAnyGrid && hasPermission(ctx, 'schedule.view_all') ? (
              <Link href={`${base}/imprimer`}>
                <Button variant="secondary">Télécharger</Button>
              </Link>
            ) : null}
            <Link href={`${base}/regles`}>
              <Button variant="secondary">Règles</Button>
            </Link>
            {canConfig ? (
              <Link href={`/e/${slug}/academic-years/${ctx.academicYear.id}`}>
                <Button variant="secondary">{config ? 'Modifier les horaires' : 'Configurer les horaires'}</Button>
              </Link>
            ) : null}
          </div>
        }
      />

      {!hasAnyGrid ? (
        <EmptyState
          title="Horaires non configurés"
          hint="Définissez d'abord les jours et horaires de cette année, depuis Années scolaires."
        />
      ) : (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium uppercase tracking-wide text-[color:var(--muted-foreground)]">
              Versions
            </h2>
            {canCreate ? <SimpleSubmit action={createVersionAction.bind(null, slug)} label="Nouvelle version" small /> : null}
          </div>

          {versions.length === 0 ? (
            <EmptyState title="Aucune version" hint="Créez une version pour saisir l'emploi du temps." />
          ) : (
            <ul className="space-y-2">
              {versions.map((v) => (
                <li key={v.id}>
                  <Card>
                    <CardContent className="flex items-center justify-between py-3">
                      <div>
                        <Link href={`${base}/${v.id}`} className="font-medium hover:underline">
                          {v.name}
                        </Link>
                        <p className="text-xs text-[color:var(--muted-foreground)]">
                          {STATUS[v.status] ?? v.status} · {v.source === 'MANUAL' ? 'Saisie manuelle' : 'Genere'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Link href={`${base}/${v.id}`} className="text-sm text-[color:var(--color-brand-ink)] hover:underline">
                          Ouvrir
                        </Link>
                        {canCreate && v.status === 'DRAFT' ? (
                          <ConfirmSubmit
                            action={deleteVersionAction.bind(null, slug, v.id)}
                            label="Supprimer"
                            variant="secondary"
                            confirmMessage={`Supprimer « ${v.name} » ?`}
                          />
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
