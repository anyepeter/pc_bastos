import { LANGUAGES } from '@/lib/translations';
import { pageUrl } from '@/lib/seo';
import { SITE_URL } from '@/lib/site';

/**
 * IndexNow: tells Bing (and Yandex, Seznam, Naver — they share one endpoint)
 * the moment a public page is added, changed or deleted, instead of waiting
 * for the next crawl. Bing's webmaster guidelines ask for it on all three.
 *
 * The key is public by design: search engines confirm it by fetching
 * public/<key>.txt, whose only content is the key. Changing it means renaming
 * that file too.
 */
export const INDEXNOW_KEY = 'bb17b3347ae3c40e36e0959f4e3a7073';

const ENDPOINT = 'https://api.indexnow.org/indexnow';
const HOST = new URL(SITE_URL).host;

/** Paths waiting to be sent; one save usually refreshes several pages. */
let pending = new Set<string>();

/**
 * Queue a public page (unprefixed form, e.g. '/events/x') for IndexNow, in both
 * languages. Everything queued in the same request goes out in one call.
 *
 * Only production pings: a preview or local save must not announce URLs, and
 * the key file is only served on the real host. Failures are ignored — a
 * missed ping just means the page waits for the normal crawl.
 */
export function queueIndexNow(path: string) {
  if (process.env.VERCEL_ENV !== 'production') return;

  const first = pending.size === 0;
  for (const language of LANGUAGES) pending.add(pageUrl(path, language));
  if (first) queueMicrotask(flush);
}

function flush() {
  const urlList = Array.from(pending);
  pending = new Set();
  if (!urlList.length) return;

  fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: HOST,
      key: INDEXNOW_KEY,
      keyLocation: `${SITE_URL}/${INDEXNOW_KEY}.txt`,
      urlList,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  }).catch(() => {});
}
