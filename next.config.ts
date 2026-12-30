import os from 'node:os';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * En-tetes de securite appliques a toutes les reponses.
 *
 * Content-Security-Policy : seul notre site et notre projet Supabase (donnees,
 * temps reel, photos) sont autorises. Un script etranger injecte dans une page ne
 * peut donc ni se charger, ni envoyer des donnees ailleurs. « unsafe-inline » reste
 * necessaire aux scripts que Next.js ecrit dans la page. En production seulement :
 * le rechargement a chaud du developpement a besoin d'eval.
 */
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabaseUrl}`,
  "font-src 'self' data:",
  `connect-src 'self' ${supabaseUrl} ${supabaseUrl.replace(/^http/, 'ws')}`,
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join('; ');

const securityHeaders = [
  ...(process.env.NODE_ENV === 'production' && supabaseUrl ? [{ key: 'Content-Security-Policy', value: csp }] : []),
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=()',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=31536000; includeSubDomains',
  },
];

/**
 * Adresses d'où l'on a le droit d'ouvrir l'application en développement.
 *
 * Next.js refuse ses ressources internes (rechargement à chaud, chargement des
 * composants client) à une page servie depuis une adresse absente de cette
 * liste. Le symptôme est sournois : la page s'affiche normalement — elle est
 * rendue par le serveur — mais plus rien ne réagit, car le code client n'est
 * jamais chargé. On a vu le cas sur http://127.0.0.1:3000.
 *
 * On y met donc TOUJOURS les adresses locales, puis les adresses IPv4 de ce
 * poste sur le réseau (ex. 192.168.1.25) pour ouvrir l'application depuis un
 * téléphone du même Wi-Fi. La liste est calculée au démarrage : elle suit un
 * changement d'adresse attribuée par la box, et redémarrer `pnpm dev` suffit à
 * la rafraîchir. Sans effet en production.
 */
// `*.localhost` (ex. censeur.localhost:3000) : une adresse par profil de test,
// chacune garde sa propre connexion dans le même navigateur.
const loopbackOrigins = ['localhost', '*.localhost', '127.0.0.1', '[::1]'];

const lanAddresses = Object.values(os.networkInterfaces())
  .flat()
  .filter((a) => a && a.family === 'IPv4' && !a.internal)
  // 169.254.x.x : adresse d'auto-configuration, signe que la box n'a rien
  // attribué. Elle n'est joignable par aucun téléphone, inutile de l'autoriser.
  .filter((a) => !a!.address.startsWith('169.254.'))
  .map((a) => a!.address);

const nextConfig: NextConfig = {
  allowedDevOrigins: [...loopbackOrigins, ...lanAddresses],

  // Build autonome : indispensable au deploiement par artefact (ADR-014).
  // La CI compile, le VPS ne fait que recevoir .next/standalone.
  output: 'standalone',

  reactStrictMode: true,

  // Ne jamais divulguer la stack technique
  poweredByHeader: false,

  // Ne pas generer AGENTS.md / CLAUDE.md a chaque `next dev` : ce sont des
  // artefacts, pas du code source du projet.
  agentRules: false,

  // Un build ne doit jamais passer malgre une erreur de type.
  typescript: { ignoreBuildErrors: false },
  // NB : Next 16 a retire l'option `eslint` de la configuration. Le lint est
  // desormais une etape a part entiere — il tourne dans `pnpm verify` et en CI,
  // avant le build.

  experimental: {
    // Server Actions : plafond aligne sur UPLOAD_MAX_SIZE_MB
    serverActions: { bodySizeLimit: '10mb' },
    // Le filtre des requêtes (src/proxy.ts) garde une copie du corps et la coupe
    // à 10 Mo par défaut : un fichier de sauvegarde d'école (72 Mo pour une grande
    // école) arrivait tronqué, donc « illisible » (constaté le 28/10/2026). La
    // vraie limite reste celle de nginx : 15 Mo partout, sauf l'envoi d'une sauvegarde.
    proxyClientMaxBodySize: '500mb',
    // Une page préchargée au survol (HoverPrefetch) sert 30 s au plus : au-delà,
    // le clic redemande la page, pour ne jamais afficher des chiffres anciens.
    staleTimes: { static: 30 },
  },

  images: {
    // Optimiseur d'images coupé : /_next/image répond 404. L'application n'utilise
    // pas next/image, et cette adresse publique traitait des images venues de
    // n'importe quel projet *.supabase.co (GHSA-2464-fhr4-w9xw, GHSA-cjq9-62q9-8jv4).
    // Pour le rouvrir un jour, n'autoriser que l'hôte exact de notre projet.
    unoptimized: true,
  },

  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
