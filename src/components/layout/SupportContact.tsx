import { readPlatformContact } from '@/features/platform/settings';

/** Téléphone et e-mail du support (Super Admin → Réglages). Rien ne s'affiche s'ils sont vides. */
export async function SupportContact({ className, label = 'Besoin d’aide ?' }: { className?: string; label?: string }) {
  const c = await readPlatformContact().catch(() => null);
  if (!c || (!c.phone && !c.email)) return null;
  return (
    <p className={className}>
      {label}{' '}
      {c.phone ? (
        <a href={`tel:${c.phone.replace(/[^+\d]/g, '')}`} className="font-semibold underline">
          {c.phone}
        </a>
      ) : null}
      {c.phone && c.email ? ' · ' : null}
      {c.email ? (
        <a href={`mailto:${c.email}`} className="font-semibold underline">
          {c.email}
        </a>
      ) : null}
    </p>
  );
}
