import type { Metadata } from 'next';
import Link from 'next/link';
import { getTenantContext } from '@/lib/tenant/context';
import { requirePageAccess } from '@/lib/permissions/guard';
import { listYearClasses } from '@/features/assignments/queries';
import { enrollmentPolicy, matriculeIsRequired } from '@/features/settings/enrollment-policy';
import { listLanguages } from '@/features/groups/language';
import { PageHeader, EmptyState } from '@/components/layout/PageHeader';
import { Alert } from '@/components/ui/alert';
import { EnrollForm } from '@/features/students/components/EnrollForm';
import { enrollAction } from '@/features/students/actions';

export const metadata: Metadata = { title: 'Inscrire un élève' };

export default async function EnrollPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getTenantContext(slug);
  requirePageAccess(ctx, 'students.create');

  if (!ctx.academicYear) {
    return (
      <div className="mx-auto max-w-2xl">
        <PageHeader title="Inscrire un élève" />
        <EmptyState title="Aucune année scolaire active" hint="Activez une année d'abord." action={{ href: `/e/${slug}/academic-years`, label: 'Gérer les années scolaires' }} />
      </div>
    );
  }

  const [classes, policy, languages] = await Promise.all([
    listYearClasses(ctx, ctx.academicYear.id),
    enrollmentPolicy(ctx),
    listLanguages(ctx, ctx.academicYear.id),
  ]);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Inscrire un élève"
        description="L'élève et les comptes de ses responsables sont créés automatiquement."
        action={
          <Link href={`/e/${slug}/students`} className="text-sm text-[color:var(--muted-foreground)] hover:underline">
            Retour
          </Link>
        }
      />
      {typeof sp.inscrit === 'string' ? (
        <Alert tone="success">
          Élève inscrit : <b>{sp.inscrit}</b>. Inscrivez le suivant dans la même classe.
          {typeof sp.avertissement === 'string' ? <> {sp.avertissement}</> : null}
        </Alert>
      ) : null}
      {classes.length === 0 ? (
        <EmptyState title="Aucune classe" hint="Créez d'abord une classe pour y inscrire l'élève." />
      ) : (
        <EnrollForm
          action={enrollAction.bind(null, slug)}
          classes={classes}
          matriculeRequired={matriculeIsRequired(policy)}
          languages={languages}
          defaultClassId={typeof sp.classe === 'string' && classes.some((c) => c.id === sp.classe) ? sp.classe : undefined}
        />
      )}
    </div>
  );
}
