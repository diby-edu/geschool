import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/env';

export default function sitemap(): MetadataRoute.Sitemap {
  return ['/', '/inscription'].map((p) => ({ url: `${publicEnv.NEXT_PUBLIC_APP_URL}${p}` }));
}
