import { revalidatePath } from 'next/cache';
import { LANGUAGES } from '@/lib/translations';
import { queueIndexNow } from '@/lib/indexnow';

/**
 * Refresh a public page in both languages after an edit.
 *
 * The pages live under app/[lang], so the cached copies are keyed /en/… and
 * /fr/… whatever the public address — revalidatePath('/events') on its own
 * would refresh nothing. Pass the address in its unprefixed form; a route pattern ('/departments/[slug]')
 * is refreshed for every language at once.
 */
export function revalidatePublicPath(path: string, type?: 'page' | 'layout') {
  const suffix = path === '/' ? '' : path;

  if (path.includes('[')) {
    revalidatePath(`/[lang]${suffix}`, type ?? 'page');
    return;
  }

  for (const language of LANGUAGES) revalidatePath(`/${language}${suffix}`, type);

  // A real page changed (or was deleted): tell IndexNow. A whole-layout
  // refresh (site settings) is not a change to any one page.
  if (type !== 'layout') queueIndexNow(path);
}
