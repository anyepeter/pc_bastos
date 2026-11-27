/**
 * Public addresses that were renamed, as [section, old slug, new slug]. Keep
 * every entry: removing one turns old links into 404s.
 */
const RENAMED_SLUGS = [
  ['members', 'ea', 'eglise-anglicane-ea'],
  ['members', 'epc', 'eglise-presbyterienne-camerounaise-epc'],
  ['members', 'nbc', 'native-baptist-church-nbc'],
  ['members', 'pcc', 'presbyterian-church-in-cameroon-pcc'],
  ['members', 'uebc', 'union-des-eglises-baptistes-du-cameroun-uebc'],
  ['members', 'cbc', 'cameroon-baptist-convention-cbc'],
  ['members', 'ueec', 'union-des-eglises-evangeliques-au-cameroun-ueec'],
  ['members', 'epa', 'eglise-protestante-africaine-epa'],
  ['members', 'eflc', 'eglise-fraternelle-lutherienne-du-cameroun-eflc'],
  ['members', 'eelc', 'eglise-evangelique-lutherienne-du-cameroun-eelc'],
  ['members', 'eec', 'eglise-evangelique-du-cameroun-eec'],
  ['members', 'mpe', 'mission-du-plein-evangile-mpe'],
  ['departments', 'education', 'departement-de-l-education-oepp'],
  ['departments', 'christian-witness', 'departement-du-temoignage-chretien-dtc'],
  ['departments', 'information-and-communication', 'departement-de-l-information-et-de-la-communication-dic'],
  ['departments', 'research-and-development', 'bureau-de-recherches-et-d-etudes-pour-le-developpement-bured'],
  ['departments', 'administration-and-finance', 'service-administratif-et-financier-saf'],
  ['departments', 'women-and-social-affairs', 'departement-des-femmes-et-des-affaires-sociales-dfas'],
  ['departments', 'youth', 'departement-de-la-jeunesse-dj'],
  ['departments', 'health', 'departement-de-la-sante-ds'],
];

/**
 * [prefix of the old address, prefix of its target]. French is bare, English
 * is /en, and the old /fr prefix goes straight to the bare French address
 * rather than through a second redirect in middleware.ts.
 */
const LANGUAGE_PREFIXES = [
  ['', ''],
  ['/en', '/en'],
  ['/fr', ''],
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  experimental: {
    // Image uploads go through a server action, which takes 1 MB by default.
    // Vercel caps a request at 4.5 MB; the editor shrinks photos before
    // sending, and the action itself refuses files over 4 MB.
    serverActions: { bodySizeLimit: '4.5mb' },
  },
  images: {
    remotePatterns: [
      // The R2 bucket that holds every upload. Same address as
      // MEDIA_BASE_URL in lib/media.ts.
      {
        protocol: 'https',
        hostname: 'pub-f74c0db0e11440b6a7693d42e90d9444.r2.dev',
        port: '',
        pathname: '/**',
      },
      // Uploads lived on Cloudinary until November 2026. Kept so restoring
      // the old URLs stays a database-only rollback.
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        port: '',
        pathname: '/**',
      },
    ],
  },
  async redirects() {
    return [
      // One host for search engines: www serves the same site, so it is
      // folded into the bare domain (the canonical in lib/site.ts).
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.cepcacameroun.com' }],
        destination: 'https://cepcacameroun.com/:path*',
        permanent: true,
      },
      // Short addresses given up on 2026-11-27 for the full official names
      // (/members/eec → /members/eglise-evangelique-du-cameroun-eec): links,
      // shares and search results that still use them land on the new page.
      ...RENAMED_SLUGS.flatMap(([section, from, to]) =>
        LANGUAGE_PREFIXES.flatMap(([prefix, target]) => [
          { source: `${prefix}/${section}/${from}`, destination: `${target}/${section}/${to}`, permanent: true },
          { source: `${prefix}/${section}/${from}/:rest*`, destination: `${target}/${section}/${to}/:rest*`, permanent: true },
        ])
      ),
      // The giving page lives at /give (the nav CTA). Several older components
      // still link to /donate and /donate/recurring, so those are folded in
      // rather than left as 404s — in every language.
      ...LANGUAGE_PREFIXES.flatMap(([prefix, target]) => [
        { source: `${prefix}/donate`, destination: `${target}/give`, permanent: false },
        { source: `${prefix}/donate/:path*`, destination: `${target}/give`, permanent: false },
        // The old "Leadership" menu entry. Links to it may still be out there.
        { source: `${prefix}/about/leadership`, destination: `${target}/about/general-secretariat`, permanent: false },
        { source: `${prefix}/about/departments`, destination: `${target}/about/general-secretariat`, permanent: false },
      ]),
    ];
  },
  async headers() {
    return [
      {
        // Vercel's own deployment addresses (*.vercel.app) serve the same
        // pages; keep them out of search results. cepcacameroun.com is not
        // matched by this pattern.
        source: '/:path*',
        has: [{ type: 'host', value: '.*\\.vercel\\.app' }],
        headers: [{ key: 'X-Robots-Tag', value: 'noindex' }],
      },
    ];
  },
};

module.exports = nextConfig;
