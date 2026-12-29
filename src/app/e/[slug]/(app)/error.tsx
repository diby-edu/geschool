'use client';

import { useEffect } from 'react';
import { Button } from '@/components/ui/button';

/**
 * Une page de l'école en erreur : le menu reste affiché, on peut aller ailleurs.
 * Jamais de détail technique ici, il part dans le journal (page Technique).
 */
export default function SchoolPageError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[error-boundary]', error);
    // Mouchard du test (0174) : la page « Une erreur est survenue » est notée.
    setTimeout(() => dispatchEvent(new CustomEvent('mouchard', { detail: { kind: 'page_error', message: `Page « Erreur » : ${error.message}${error.digest ? ` (${error.digest})` : ''}` } })), 0);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-xl font-semibold tracking-tight">Une erreur est survenue</h1>
      <p className="max-w-sm text-sm text-[color:var(--muted-foreground)]">
        Les informations n&apos;ont pas pu être chargées. Rien n&apos;est effacé : réessayez dans un
        instant. Si le problème persiste, contactez le support.
      </p>
      <Button className="mt-2" onClick={reset}>
        Réessayer
      </Button>
    </div>
  );
}
