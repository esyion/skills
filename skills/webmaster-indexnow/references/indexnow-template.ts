import { after } from 'next/server';
import { LIVE_LOCALES, localizePath } from './locale';
import { getSiteUrl } from './seo';

const ENDPOINT = 'https://api.indexnow.org/indexnow';
const BATCH_SIZE = 10_000;
type Locale = (typeof LIVE_LOCALES)[number];

export interface IndexNowPayload {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
}

export type IndexNowResult =
  | { submitted: true; status: 200 | 202; urlCount: number }
  | { submitted: false; reason: string; status?: number; acceptedCount: number };

export function getIndexNowKey(): string | null {
  const key = process.env.INDEXNOW_KEY?.trim();
  return key && /^[a-zA-Z0-9-]{8,128}$/.test(key) ? key : null;
}

function productionOrigin(): string | null {
  const { NODE_ENV, VERCEL, VERCEL_ENV, INDEXNOW_ENV, INDEXNOW_PRODUCTION_ORIGIN } = process.env;
  if (NODE_ENV !== 'production' || !INDEXNOW_PRODUCTION_ORIGIN ||
      (VERCEL_ENV ?? INDEXNOW_ENV) !== 'production' ||
      (VERCEL && VERCEL_ENV !== 'production') ||
      (INDEXNOW_ENV !== undefined && INDEXNOW_ENV !== 'production')) return null;

  const site = new URL(getSiteUrl());
  const pinned = new URL(INDEXNOW_PRODUCTION_ORIGIN);
  if (site.protocol !== 'https:' || site.port || site.href !== site.origin + '/' ||
      pinned.href !== site.href || !site.hostname.includes('.') ||
      /(?:^|\.)(?:localhost|local|internal|\d+)$|\.$/.test(site.hostname)) return null;
  return site.origin;
}

// Pass only locales whose public content actually changed.
function changedUrls(site: string, paths: string[], locales: readonly Locale[]): string[] {
  const urls = new Set<string>();
  for (const raw of paths) {
    const path = raw.trim();
    if (!path) continue;
    if (!/^\/(?!\/)/.test(path) || path.includes('\\')) throw new Error('Invalid public path');
    for (const locale of locales) {
      if (!LIVE_LOCALES.includes(locale)) throw new Error('Unknown locale');
      const localized = localizePath(path, locale);
      const url = new URL(localized, site);
      if (!/^\/(?!\/)/.test(localized) || url.origin !== site || url.username || url.password) {
        throw new Error('Invalid localized URL');
      }
      url.hash = '';
      if (url.href.length >= 2048) throw new Error('URL too long');
      urls.add(url.href);
    }
  }
  return [...urls];
}

export async function notifyIndexNow(
  basePaths: string[], locales: readonly Locale[] = LIVE_LOCALES,
): Promise<IndexNowResult> {
  let acceptedCount = 0;
  let reason = 'invalid-configuration-or-path';
  try {
    const site = productionOrigin();
    if (!site) return { submitted: false, reason: 'skipped-non-production', acceptedCount };
    const key = getIndexNowKey();
    if (!key) return { submitted: false, reason: 'missing-or-invalid-key', acceptedCount };
    const urls = changedUrls(site, basePaths, locales);
    if (!urls.length) return { submitted: false, reason: 'empty-payload', acceptedCount };

    let pending = false;
    reason = 'network-error';
    while (acceptedCount < urls.length) {
      const payload: IndexNowPayload = {
        host: new URL(site).hostname, key, keyLocation: site + '/' + key + '.txt',
        urlList: urls.slice(acceptedCount, acceptedCount + BATCH_SIZE),
      };
      const res = await fetch(ENDPOINT, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5_000),
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
        body: JSON.stringify(payload),
      });
      await res.body?.cancel();
      if (res.redirected || (res.status !== 200 && res.status !== 202)) {
        return { submitted: false, reason: 'http-' + res.status, status: res.status, acceptedCount };
      }
      acceptedCount += payload.urlList.length;
      pending ||= res.status === 202;
    }
    return { submitted: true, status: pending ? 202 : 200, urlCount: acceptedCount };
  } catch {
    return { submitted: false, reason, acceptedCount };
  }
}

// Register only after the mutation has committed and cache invalidation has succeeded.
export function scheduleIndexNow(basePaths: string[], locales: readonly Locale[] = LIVE_LOCALES): void {
  try {
    after(async () => {
      const result = await notifyIndexNow(basePaths, locales);
      if (result.submitted === false && result.reason !== 'skipped-non-production') {
        console.warn('[indexnow]', result.reason, 'previously accepted:', result.acceptedCount);
      }
    });
  } catch {
    console.warn('[indexnow] Unable to schedule notification');
  }
}
