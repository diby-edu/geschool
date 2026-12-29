'use client';

import { useEffect } from 'react';

/**
 * Prévient le mouchard du test (0174) qu'une page d'erreur s'affiche. Sans
 * mouchard allumé, personne n'écoute : ne fait rien.
 */
export function MouchardPing({ message }: { message: string }) {
  useEffect(() => {
    const t = setTimeout(() => dispatchEvent(new CustomEvent('mouchard', { detail: { kind: 'page_error', message } })), 0);
    return () => clearTimeout(t);
  }, [message]);
  return null;
}
