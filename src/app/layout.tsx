import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import { THEME_COOKIE, parseTheme } from '@/lib/theme';
import { locale } from '@/i18n/request';
import { publicEnv } from '@/lib/env';
import { ServiceWorkerRegister } from '@/components/pwa/ServiceWorkerRegister';
import { Mouchard } from '@/components/mouchard/Mouchard';
import { mouchardOn } from '@/services/test-journal';
import { OfflineBanner } from '@/components/pwa/OfflineBanner';
import { ChunkErrorReload } from '@/components/pwa/ChunkErrorReload';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_APP_URL),
  openGraph: { type: 'website', locale: 'fr_CI', siteName: publicEnv.NEXT_PUBLIC_PLATFORM_NAME, images: ['/icons/512'] },
  title: {
    default: publicEnv.NEXT_PUBLIC_PLATFORM_NAME,
    template: `%s · ${publicEnv.NEXT_PUBLIC_PLATFORM_NAME}`,
  },
  description: "Plateforme de gestion d'établissements scolaires",
  // Aucune donnée scolaire ne doit se retrouver dans un moteur de recherche.
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, statusBarStyle: 'default', title: publicEnv.NEXT_PUBLIC_PLATFORM_NAME },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // L'appel et la consultation se font sur téléphone : le zoom doit rester
  // possible. Le bloquer serait un défaut d'accessibilité.
  maximumScale: 5,
  themeColor: '#0e2a25',
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const messages = await getMessages();
  // Choix clair / sombre de la personne (cookie) : la page arrive dans le bon theme.
  const theme = parseTheme((await cookies()).get(THEME_COOKIE)?.value);
  // Mouchard du test complet (0174) : présent seulement quand il est allumé.
  const mouchard = await mouchardOn();

  return (
    <html lang={locale} suppressHydrationWarning {...(theme ? { 'data-theme': theme } : {})}>
      <body>
        <ServiceWorkerRegister />
        <ChunkErrorReload />
        <OfflineBanner />
        {mouchard ? <Mouchard /> : null}
        <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
