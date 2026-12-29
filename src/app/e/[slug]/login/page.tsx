import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { SchoolLoginForm } from '@/features/auth/components/SchoolLoginForm';
import { resolveSchoolBySlug } from '@/features/auth/service';
import { AuthFrame } from '@/components/layout/AuthFrame';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const school = await resolveSchoolBySlug(slug);
  return { title: school ? `Connexion — ${school.name}` : 'Connexion' };
}

export default async function SchoolLoginPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const school = await resolveSchoolBySlug(slug);
  // Slug inconnu : 404, on ne confirme pas l'existence d'un etablissement.
  if (!school) notFound();

  return (
    <AuthFrame schoolName={school.name}>
          <Card>
            <CardHeader>
              <CardTitle>Espace de l&apos;établissement</CardTitle>
              <CardDescription>
                Parents et enseignants. Utilisez votre téléphone ou votre email.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SchoolLoginForm slug={slug} />
            </CardContent>
          </Card>
    </AuthFrame>
  );
}
