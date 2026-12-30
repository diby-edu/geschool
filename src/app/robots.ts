import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/env';

/** Les moteurs de recherche voient l'accueil et l'inscription, rien d'autre. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: ['/$', '/inscription', '/_next/static/', '/icons/'], disallow: '/' },
    sitemap: `${publicEnv.NEXT_PUBLIC_APP_URL}/sitemap.xml`,
  };
}
