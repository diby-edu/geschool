import Link from 'next/link';
import { AppLogo } from './AppLogo';
import { SupportContact } from './SupportContact';

/**
 * Cadre des pages de connexion, design « forêt et ambre » (2026-11-19) : à
 * gauche un panneau vert forêt qui dit ce que fait l'application, à droite le
 * formulaire (la Card sobre habituelle : ses jetons s'adaptent au thème, et
 * c'est elle qui porte l'accessibilité du clavier). Sur téléphone, le panneau
 * se réduit à un bandeau au-dessus du formulaire.
 */
const FEATURES = [
  'Appel heure par heure',
  'Notes et bulletins A4',
  'Emploi du temps automatique',
  'Espace Parent',
  'Fonctionne hors ligne',
  'Alertes et SMS',
];

export function AuthFrame({ schoolName, children }: { schoolName?: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh md:grid-cols-[1.05fr_1fr]">
      <aside
        className="relative flex flex-col justify-between gap-8 overflow-hidden px-6 py-8 text-[#f3eee3] md:px-14 md:py-12"
        style={{
          background:
            'radial-gradient(circle at 20% 15%, #2b6b5e 0, transparent 45%), radial-gradient(circle at 85% 80%, #6b4a16 0, transparent 40%), #0e2a25',
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute -right-28 top-28 hidden h-[400px] w-[400px] rounded-full md:block"
          style={{ border: '56px solid rgba(233, 162, 59, 0.12)' }}
        />
        <Link href="/" className="relative w-fit text-white" style={{ '--muted-foreground': '#9fb6ae' } as React.CSSProperties}>
          <AppLogo />
        </Link>
        <div className="relative">
          {schoolName ? <p className="mb-2 text-sm font-semibold uppercase tracking-[0.1em] text-[#e9a23b]">{schoolName}</p> : null}
          <h1 className="max-w-[30rem] text-3xl font-extrabold leading-[1.08] tracking-tight [text-wrap:balance] md:text-[2.6rem]">
            Toute l’école, <span className="text-[#e9a23b]">de l’appel au bulletin</span>.
          </h1>
          <p className="mt-3 hidden max-w-[29rem] text-[15px] text-[#c9d6d1] md:block">
            Les enseignants font l’appel depuis leur téléphone, les parents suivent leurs enfants, la direction voit tout
            en temps réel.
          </p>
        </div>
        <ul className="relative hidden max-w-[32rem] grid-cols-2 gap-x-5 gap-y-2.5 text-sm text-[#dde7e3] md:grid">
          {FEATURES.map((f) => (
            <li key={f} className="flex items-center gap-2">
              <span aria-hidden className="h-2 w-2 shrink-0 rounded-[3px] bg-[#e9a23b]" />
              {f}
            </li>
          ))}
        </ul>
      </aside>
      <main className="flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">
          {children}
          <SupportContact className="mt-5 text-center text-sm text-[color:var(--muted-foreground)]" />
        </div>
      </main>
    </div>
  );
}
