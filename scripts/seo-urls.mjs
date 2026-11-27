/**
 * Writes SEO-URLS.txt: every page of the live site, read from its sitemap and
 * grouped for pasting into Google Search Console (URL inspection → Request
 * indexing) and Bing Webmaster Tools (URL submission).
 *
 *   npm run seo-urls               refresh SEO-URLS.txt
 *   npm run seo-urls -- --indexnow also send every URL to IndexNow (Bing etc.)
 *
 * It reads the deployed sitemap, not the database, so the list is exactly what
 * search engines see. Run it after a deploy or after publishing new content.
 */
import { writeFileSync } from 'node:fs';

const SITE = 'https://cepcacameroun.com';
const KEY = 'bb17b3347ae3c40e36e0959f4e3a7073'; // lib/indexnow.ts

const xml = await (await fetch(`${SITE}/sitemap.xml`, { cache: 'no-store' })).text();
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
if (!urls.length) throw new Error('The sitemap listed no URLs.');

const groups = [
  ['Main pages', (p) => !/^\/(events|news|blogs|workshops|charity|members|departments)\/./.test(p)],
  ['Member churches', (p) => p.startsWith('/members/')],
  ['Departments', (p) => p.startsWith('/departments/')],
  ['Events', (p) => p.startsWith('/events/')],
  ['News', (p) => p.startsWith('/news/')],
  ['Blog, workshops and charity', (p) => /^\/(blogs|workshops|charity)\//.test(p)],
];

const isEnglish = (url) => /^\/en(\/|$)/.test(new URL(url).pathname);
const plain = (url) => new URL(url).pathname.replace(/^\/en(?=\/|$)/, '') || '/';
const sections = groups
  .map(([title, test]) => {
    const inGroup = urls.filter((u) => test(plain(u)));
    const fr = inGroup.filter((u) => !isEnglish(u));
    const en = inGroup.filter(isEnglish);
    if (!inGroup.length) return '';
    return [`## ${title} (${inGroup.length})`, '', '# Français (default)', ...fr, '', '# English', ...en, ''].join('\n');
  })
  .filter(Boolean);

const today = new Date().toISOString().slice(0, 10);
writeFileSync(
  'SEO-URLS.txt',
  [
    `# cepcacameroun.com — ${urls.length} URLs, from ${SITE}/sitemap.xml on ${today}`,
    '# Regenerate with: npm run seo-urls',
    '#',
    `# Sitemap to submit (Google and Bing): ${SITE}/sitemap.xml`,
    '# Google Search Console: URL inspection → paste one URL → Request indexing (about 10 a day).',
    '# Bing Webmaster Tools: URL submission → paste many at once (its page shows your daily quota).',
    '# Start with the French main pages, then member churches and departments.',
    '',
    ...sections,
  ].join('\n')
);
console.log(`SEO-URLS.txt: ${urls.length} URLs`);

if (process.argv.includes('--indexnow')) {
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: new URL(SITE).host,
      key: KEY,
      keyLocation: `${SITE}/${KEY}.txt`,
      urlList: urls,
    }),
  });
  // 200 = accepted, 202 = accepted while the key is being checked.
  console.log(`IndexNow: HTTP ${response.status} for ${urls.length} URLs`);
}
