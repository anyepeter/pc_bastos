import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from '@/lib/auth/session-token';
import { DEFAULT_LANGUAGE, LANGUAGE_COOKIE, PREFIXED_LANGUAGE, splitLanguage } from '@/lib/locale-path';

/**
 * Two jobs, by address:
 *
 * 1. /admin — first gate on the dashboard (guardDashboard below).
 *
 * 2. Every public page — the language of the address. The pages live in
 *    app/[lang]; French, the council's working language, has the bare
 *    addresses and English lives under /en:
 *
 *      /events      → rendered from /fr/events (a rewrite: the URL stays)
 *      /en/events   → rendered as is
 *      /fr/events   → 308 to /events, so French has one address (and the
 *                     French links from before 2026-11-27, when English was
 *                     the bare address, keep working)
 *
 *    A bare address is sent to its English twin (307) when the reader wants
 *    English: their last choice (the `lang` cookie, set by the language
 *    switcher or by visiting an /en page) or, with no choice yet, a device
 *    set to English (Accept-Language). Crawlers are never steered, so each
 *    language keeps one stable address in the index.
 */
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return guardDashboard(request);
  }

  // The dashboard login is English-only and outside app/[lang].
  if (pathname === '/sign-in' || pathname.startsWith('/sign-in/')) {
    return NextResponse.next();
  }

  const { language, path } = splitLanguage(pathname);

  if (language === DEFAULT_LANGUAGE) {
    const url = request.nextUrl.clone();
    url.pathname = path;
    return NextResponse.redirect(url, 308);
  }

  if (language === PREFIXED_LANGUAGE) {
    const response = NextResponse.next();
    if (request.cookies.get(LANGUAGE_COOKIE)?.value !== PREFIXED_LANGUAGE) {
      response.cookies.set(LANGUAGE_COOKIE, PREFIXED_LANGUAGE, { path: '/', maxAge: 31536000, sameSite: 'lax' });
    }
    return response;
  }

  // Only plain page loads are steered; a form post or server action to a
  // French address must reach it. The reader's own choice (the cookie) wins;
  // without one, the device's language decides.
  const isRead = request.method === 'GET' || request.method === 'HEAD';
  const chosen = request.cookies.get(LANGUAGE_COOKIE)?.value;
  const wantsPrefixed = chosen ? chosen === PREFIXED_LANGUAGE : deviceLanguage(request) === PREFIXED_LANGUAGE;
  if (isRead && wantsPrefixed) {
    const url = request.nextUrl.clone();
    url.pathname = path === '/' ? `/${PREFIXED_LANGUAGE}` : `/${PREFIXED_LANGUAGE}${path}`;
    return NextResponse.redirect(url, 307);
  }

  const url = request.nextUrl.clone();
  url.pathname = path === '/' ? `/${DEFAULT_LANGUAGE}` : `/${DEFAULT_LANGUAGE}${path}`;
  return NextResponse.rewrite(url);
}

/** Search engine, AI and link-preview bots: never redirected by language. */
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|lighthouse|headless/i;

/**
 * The device's preferred language between French and English, from
 * Accept-Language ("en-GB,en;q=0.9,fr;q=0.8" → 'en'), or null when it names
 * neither, or for a bot. Other languages are skipped, so "de,en;q=0.5" is
 * English and "de" alone stays on the French default.
 */
function deviceLanguage(request: NextRequest): string | null {
  if (BOT.test(request.headers.get('user-agent') || '')) return null;

  const header = request.headers.get('accept-language');
  if (!header) return null;

  let best: { language: string; q: number } | null = null;
  for (const part of header.split(',')) {
    const [tag, ...params] = part.trim().toLowerCase().split(';');
    const language = tag.split('-')[0];
    if (language !== 'en' && language !== 'fr') continue;
    const qParam = params.find((p) => p.trim().startsWith('q='));
    const q = qParam ? Number(qParam.trim().slice(2)) : 1;
    if (!(q > 0)) continue;
    // Equal weights keep the earlier entry: the header lists preference order.
    if (!best || q > best.q) best = { language, q };
  }
  return best?.language ?? null;
}

/**
 * First gate on /admin. It only checks that the request carries a cookie this
 * server signed — middleware runs on the Edge runtime and cannot reach the
 * database, so it cannot know the account's role or whether the session was
 * revoked.
 *
 * That is deliberate, not a shortcut: the real checks live where the data is.
 * app/admin/layout.tsx re-resolves the role from the database on every render,
 * and every write action calls requireSuperAdmin()/requireAdminSession(). This
 * gate exists so a signed-out visitor gets a clean redirect to the login page
 * instead of a rendered shell.
 */
async function guardDashboard(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const payload = await verifySessionToken(token);

  if (payload) return NextResponse.next();

  const loginUrl = new URL('/sign-in', request.url);

  // Come back to where they were headed, as a relative path only — the login
  // page sanitises this again before it is used.
  const target = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  if (target && target !== '/admin') {
    loginUrl.searchParams.set('redirect', target);
  }

  const response = NextResponse.redirect(loginUrl);

  // Drop a stale or forged cookie so the browser stops sending it.
  if (token) response.cookies.delete(SESSION_COOKIE);

  return response;
}

export const config = {
  // Everything except Next's own files, the public folder's files and the
  // generated files at the root (robots.txt, sitemap.xml, llms.txt,
  // manifest.webmanifest, favicon.ico) — anything with an extension.
  matcher: ['/((?!_next/|__nextjs|api/|images/|locales/|.*\\.[A-Za-z0-9]+$).*)'],
};
