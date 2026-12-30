import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { beforeEach, test } from 'node:test';

const template = new URL('../../skills/webmaster-indexnow/references/indexnow-template.ts', import.meta.url);
const adapters = new Map([
  ['next/server', './adapter.mjs'], ['./seo', './adapter.mjs'], ['./locale', './next/lib/locale.ts'],
]);
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL === template.href && adapters.has(specifier)) {
      return { shortCircuit: true, url: new URL(adapters.get(specifier), import.meta.url).href };
    }
    return next(specifier, context);
  },
});
const { notifyIndexNow, scheduleIndexNow } = await import(template.href);
hooks.deregister();

const site = 'https://example.org';
const key = 'abcd-1234';
let calls;
let statuses;
beforeEach(() => {
  calls = [];
  statuses = [];
  delete process.env.VERCEL;
  delete process.env.VERCEL_ENV;
  Object.assign(process.env, {
    NODE_ENV: 'production', INDEXNOW_ENV: 'production', INDEXNOW_PRODUCTION_ORIGIN: site,
    TEST_ORIGIN: site, INDEXNOW_KEY: key,
  });
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init, data: JSON.parse(init.body) });
    const status = statuses.shift() ?? 200;
    if (status instanceof Error) throw status;
    return new Response(null, { status });
  };
});

test('development, preview, missing environment, bad keys and unpinned origins submit nothing', async () => {
  for (const [name, value] of [
    ['NODE_ENV', 'development'], ['VERCEL_ENV', 'preview'], ['VERCEL', '1'],
    ['INDEXNOW_ENV', 'staging'], ['INDEXNOW_ENV', ''], ['INDEXNOW_PRODUCTION_ORIGIN', ''],
    ['INDEXNOW_KEY', ''], ['INDEXNOW_KEY', '1234567'], ['INDEXNOW_KEY', 'a'.repeat(129)],
    ['INDEXNOW_KEY', 'invalid_key'], ['TEST_ORIGIN', 'https://preview.example.org'],
    ['TEST_ORIGIN', site + '/path'], ['TEST_ORIGIN', 'not-a-url'],
  ]) {
    const previous = process.env[name];
    process.env[name] = value;
    assert.equal((await notifyIndexNow(['/article'])).submitted, false, name);
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  }
  for (const url of ['https://localhost', 'https://[::1]', 'https://127.0.0.1', 'https://user@example.org',
    'http://example.org', 'https://host.local', 'https://example.org:8080']) {
    process.env.TEST_ORIGIN = process.env.INDEXNOW_PRODUCTION_ORIGIN = url;
    assert.equal((await notifyIndexNow(['/article'])).submitted, false, url);
  }
  assert.equal(calls.length, 0);
});

test('invalid paths and locales cannot trigger partial or off-site submissions', async () => {
  for (const paths of [[], [' '], ['/good', '//other.org'], ['https://other.org'], ['/\\other.org']]) {
    assert.equal((await notifyIndexNow(paths)).submitted, false);
  }
  assert.equal((await notifyIndexNow(['/post'], ['fr'])).submitted, false);
  assert.equal(calls.length, 0);
});

test('Vercel production submits one deduplicated payload for the affected locale', async () => {
  delete process.env.INDEXNOW_ENV;
  process.env.VERCEL_ENV = 'production';
  statuses.push(202);
  const result = await notifyIndexNow(['/a', '/a#fragment', '/b'], ['zh']);
  assert.deepEqual(result, { submitted: true, status: 202, urlCount: 2 });
  assert.equal(calls.length, 1);
  const { url, init, data } = calls[0];
  assert.equal(url, 'https://api.indexnow.org/indexnow');
  assert.equal(init.method, 'POST');
  assert.equal(init.redirect, 'error');
  assert.ok(init.signal instanceof AbortSignal);
  assert.deepEqual(data, { host: 'example.org', key, keyLocation: site + '/' + key + '.txt',
    urlList: [site + '/zh/a', site + '/zh/b'] });
});

test('multi-locale batches preserve all 10,002 URLs and pending verification state', async () => {
  const paths = Array.from({ length: 5001 }, (_, i) => '/' + i);
  statuses.push(202, 200);
  assert.deepEqual(await notifyIndexNow(paths), { submitted: true, status: 202, urlCount: 10002 });
  assert.deepEqual(calls.map(c => c.data.urlList.length), [10000, 2]);
  assert.deepEqual(calls.flatMap(c => c.data.urlList), paths.flatMap(p => [site + '/en' + p, site + '/zh' + p]));
});

test('HTTP errors, throttling and timeouts stop further batches without throwing', async () => {
  const paths = Array.from({ length: 10001 }, (_, i) => '/' + i);
  for (const error of [403, 429, 500, 307, new Error('timeout')]) {
    calls = [];
    statuses.push(200, error);
    const result = await notifyIndexNow(paths);
    assert.equal(result.submitted, false);
    assert.equal(result.acceptedCount, 10000);
    assert.equal(calls.length, 2);
  }
});

test('after defers submission, and registration failures never break the save', async () => {
  let deferred;
  globalThis.scheduleForTest = fn => { deferred = fn; };
  scheduleIndexNow(['/new']);
  assert.equal(calls.length, 0);
  await deferred();
  assert.equal(calls.length, 1);
  globalThis.scheduleForTest = () => { throw new Error('no request context'); };
  assert.doesNotThrow(() => scheduleIndexNow(['/new']));
  assert.equal(calls.length, 1);
});
