import { parseArgs } from 'node:util';

const ENDPOINT = 'https://api.indexnow.org/indexnow';
const BATCH_SIZE = 10_000;
const USAGE = `node indexnow-push.mjs --site https://example.com --key KEY
  (--url URL [--url URL ...] | --full-site [--sitemap URL])
  [--dry-run | --submit]
Default: preview only. Reads the key file and any selected sitemaps.
--url selects recently changed public URLs. --full-site is for a site-wide change.
--submit requires INDEXNOW_PRODUCTION_ORIGIN matching --site.
NEXT_PUBLIC_SITE_URL and INDEXNOW_KEY can supply --site and --key.`;

function options(args) {
  const { values, tokens } = parseArgs({
    args, strict: true, tokens: true,
    options: {
      site: { type: 'string' }, key: { type: 'string' },
      url: { type: 'string', multiple: true }, sitemap: { type: 'string' },
      'full-site': { type: 'boolean' }, 'dry-run': { type: 'boolean' },
      submit: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    },
  });
  const seen = new Set();
  for (const token of tokens) {
    if (token.kind !== 'option') throw new Error('Unexpected argument separator');
    if (seen.has(token.name) && token.name !== 'url') throw new Error('Duplicate --' + token.name);
    if (token.value !== undefined && !token.value.trim()) throw new Error('Empty --' + token.name);
    seen.add(token.name);
  }
  if (values['dry-run'] && values.submit) throw new Error('Choose either --dry-run or --submit');
  if (!values.help && (Boolean(values.url) === Boolean(values['full-site']) ||
      (values.sitemap && !values['full-site']))) {
    throw new Error('Use --url for changes or --full-site [--sitemap URL] for a site-wide change');
  }
  return values;
}

function origin(raw) {
  if (!raw) throw new Error('Missing --site or NEXT_PUBLIC_SITE_URL');
  const site = new URL(raw);
  if (site.protocol !== 'https:' || site.username || site.password || site.port ||
      site.href !== site.origin + '/' || !site.hostname.includes('.') ||
      /(?:^|\.)(?:localhost|local|internal|\d+)$|\.$/.test(site.hostname)) {
    throw new Error('Expected a canonical HTTPS site root with a public DNS name');
  }
  return site.origin;
}

function sameOrigin(raw, site) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.origin !== site || url.username || url.password) {
    throw new Error('Refusing cross-origin or credentialed URL');
  }
  url.hash = '';
  if (url.href.length >= 2048) throw new Error('URL too long');
  return url.href;
}

async function read(url, request, limit) {
  const res = await request(url, { redirect: 'error', signal: AbortSignal.timeout(15_000) });
  if (res.status !== 200 || res.redirected || (res.url && res.url !== url) || !res.body) {
    throw new Error('Expected a direct HTTP 200 response, received HTTP ' + res.status);
  }
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let text = '';
  for await (const chunk of res.body) {
    limit -= chunk.length;
    if (limit < 0) throw new Error('Response exceeds size limit');
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

async function collect(root, normalize, request, urls) {
  const { parseSitemap } = await import('./sitemap.mjs').catch((error) => {
    if (error.code === 'ERR_MODULE_NOT_FOUND') {
      throw new Error('Install sitemap dependencies with npm ci --ignore-scripts in the scripts directory');
    }
    throw error;
  });
  const seen = new Set();
  async function visit(url, depth) {
    if (seen.has(url)) return;
    if (depth > 3 || seen.size >= 100) throw new Error('Sitemap traversal limit exceeded, no submission');
    seen.add(url);
    const { index, locations } = parseSitemap(await read(url, request, 50 * 1024 * 1024));
    for (const raw of locations) {
      const location = normalize(raw);
      if (index) await visit(location, depth + 1);
      else urls.add(location);
      if (urls.size > 250_000) throw new Error('URL limit exceeded, no submission');
    }
  }
  await visit(root, 0);
}

export async function run(argv, env, request) {
  const args = options(argv);
  if (args.help) return console.log(USAGE);
  const site = origin(args.site ?? env.NEXT_PUBLIC_SITE_URL);
  const key = (args.key ?? env.INDEXNOW_KEY ?? '').trim();
  if (!/^[a-zA-Z0-9-]{8,128}$/.test(key)) throw new Error('Missing or invalid IndexNow key');
  if (args.submit && (!env.INDEXNOW_PRODUCTION_ORIGIN || origin(env.INDEXNOW_PRODUCTION_ORIGIN) !== site ||
      (env.VERCEL_ENV !== undefined && env.VERCEL_ENV !== 'production') ||
      (env.VERCEL && env.VERCEL_ENV !== 'production') ||
      (env.INDEXNOW_ENV !== undefined && env.INDEXNOW_ENV !== 'production'))) {
    throw new Error('Submission requires a matching INDEXNOW_PRODUCTION_ORIGIN outside preview environments');
  }

  const normalize = (raw) => sameOrigin(raw, site);
  const urls = new Set(args.url?.map(normalize));
  const root = args['full-site'] && normalize(args.sitemap ?? site + '/sitemap.xml');
  const keyLocation = site + '/' + key + '.txt';
  if ((await read(keyLocation, request, 1024)).trim() !== key) throw new Error('Key file mismatch');
  if (root) await collect(root, normalize, request, urls);
  if (!urls.size) throw new Error('No URLs found');

  const list = [...urls];
  console.log(site, args['full-site'] ? 'full site' : 'changes', list.length, 'unique URLs');
  if (!args.submit) {
    console.log('Dry run. No URLs submitted.');
    if (root) console.log('Sitemap sample (paths only):', list.slice(0, 5).map(url => new URL(url).pathname));
    else for (const url of list) console.log(url);
    return;
  }
  const host = new URL(site).hostname;
  for (let offset = 0; offset < list.length; offset += BATCH_SIZE) {
    const urlList = list.slice(offset, offset + BATCH_SIZE);
    const res = await request(ENDPOINT, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host, key, keyLocation, urlList }),
    }).catch(() => {
      throw new Error('Submission outcome unknown. Previously accepted URLs: ' + offset);
    });
    await res.body?.cancel();
    if (res.redirected || ![200, 202].includes(res.status)) {
      throw new Error('IndexNow HTTP ' + res.status + '. Previously accepted URLs: ' + offset);
    }
    console.log('HTTP', res.status, res.status === 202 ? 'verification pending' : 'accepted',
      offset + urlList.length, 'of', list.length);
  }
}
