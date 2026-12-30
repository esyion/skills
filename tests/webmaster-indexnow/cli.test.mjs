import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { run } from '../../skills/webmaster-indexnow/scripts/indexnow.mjs';

const site = 'https://example.org';
const key = '01234567';
const keyFile = site + '/' + key + '.txt';
const root = site + '/sitemap.xml';
const change = ['--url', site + '/page'];
const full = ['--full-site', '--submit'];
const env = { NEXT_PUBLIC_SITE_URL: site, INDEXNOW_KEY: key, INDEXNOW_PRODUCTION_ORIGIN: site };

function xml(locations, index = false) {
  const tag = index ? 'sitemap' : 'url';
  const parent = index ? 'sitemapindex' : 'urlset';
  return '<' + parent + '>' + locations.map(loc => '<' + tag + '><loc>' + loc +
    '</loc></' + tag + '>').join('') + '</' + parent + '>';
}

function fixture(routes = {}, statuses = []) {
  const reads = [];
  const posts = [];
  async function request(url, init) {
    assert.equal(init.redirect, 'error');
    assert.ok(init.signal instanceof AbortSignal);
    if (init.method === 'POST') {
      assert.equal(url, 'https://api.indexnow.org/indexnow');
      posts.push(JSON.parse(init.body));
      const status = statuses.shift() ?? 200;
      if (status instanceof Error) throw status;
      return new Response(null, { status });
    }
    reads.push(url);
    const body = routes[url] ?? (url === keyFile ? key : undefined);
    assert.notEqual(body, undefined, 'Unexpected GET ' + url);
    return body instanceof Response ? body : new Response(body);
  }
  return { reads, posts, exec: (args, overrides) => run(args, { ...env, ...overrides }, request) };
}

test('installed CLI help and invalid flags exit correctly without a configured site', () => {
  const cli = fileURLToPath(new URL('../../skills/webmaster-indexnow/scripts/indexnow-push.mjs', import.meta.url));
  for (const [flag, status] of [['--help', 0], ['--dryrun', 1]]) {
    const result = spawnSync(process.execPath, [cli, flag], { env: {} });
    assert.equal(result.status, status);
  }
});

test('unknown, ambiguous, missing and conflicting arguments fail before I/O', async () => {
  const f = fixture();
  for (const args of [
    [...change, '--dryrun'], [...change, '--submit', '--dry-run'], ['--submit'],
    [...change, '--key', '--dry-run'], [...change, '--key', 'bad'], [...change, '--site'],
    [...change, '--full-site'], [...change, '--sitemap', root], [...change, '--submit', '--submit'],
    ['--full-site', '--sitemap', 'https://elsewhere.org/x'], ['--url', 'https://user@example.org/a'],
    ['--url', 'https://elsewhere.org/a'], ['--url', 'http://example.org/a'],
  ]) await assert.rejects(f.exec(args));
  assert.deepEqual([f.reads, f.posts], [[], []]);
});

test('dry run is the default even with a production key and origin', async () => {
  const f = fixture({ [root]: xml([site]) });
  await f.exec(change);
  await f.exec(['--full-site', '--dry-run']);
  assert.deepEqual(f.reads, [keyFile, keyFile, root]);
  assert.deepEqual(f.posts, []);
});

test('manual previews show every public URL including language query parameters', async () => {
  const f = fixture();
  const pages = Array.from({ length: 6 }, (_, i) => site + '/post-' + i + '?lang=zh');
  const lines = [];
  const log = console.log;
  try {
    console.log = (...args) => lines.push(args.join(' '));
    await f.exec(pages.flatMap(page => ['--url', page]));
  } finally {
    console.log = log;
  }
  assert.deepEqual(lines.slice(-pages.length), pages);
  assert.equal(f.posts.length, 0);
});

test('only explicit changed URLs reach the API, with fragments removed and duplicates collapsed', async () => {
  const f = fixture({}, [202]);
  await f.exec([...change, '--url', site + '/page#top', '--url', site + '/deleted', '--submit']);
  assert.deepEqual(f.reads, [keyFile]);
  assert.deepEqual(f.posts, [{ host: 'example.org', key, keyLocation: keyFile,
    urlList: [site + '/page', site + '/deleted'] }]);
});

test('production origin, platform environment and public HTTPS site are checked before I/O', async () => {
  const f = fixture();
  for (const override of [
    { INDEXNOW_PRODUCTION_ORIGIN: '' }, { INDEXNOW_PRODUCTION_ORIGIN: 'https://www.example.org' },
    { VERCEL_ENV: 'preview' }, { VERCEL: '1' }, { INDEXNOW_ENV: 'staging' },
  ]) await assert.rejects(f.exec([...change, '--submit'], override));
  for (const raw of ['http://example.org', site + '/path', 'https://localhost',
    'https://127.0.0.1', 'https://[::1]', 'https://sub.localhost', 'https://user@example.org']) {
    await assert.rejects(f.exec(['--full-site', '--site', raw]));
  }
  assert.deepEqual([f.reads, f.posts], [[], []]);
});

test('redirects, bad key files and oversized responses fail closed', async () => {
  for (const routes of [
    { [keyFile]: Response.redirect('https://other.org/key') },
    { [keyFile]: 'wrong' }, { [keyFile]: ' '.repeat(1024) + key },
    { [root]: Response.redirect('https://other.org/map') },
    { [root]: xml([site + '/child'], true), [site + '/child']: Response.redirect(root) },
  ]) {
    const f = fixture(routes);
    await assert.rejects(f.exec(full), /HTTP 30|mismatch|size limit/);
    assert.deepEqual(f.posts, []);
  }
});

test('native fetch never visits a second origin through a redirect', async () => {
  let hits = 0;
  const destination = createServer((req, res) => { hits++; res.end(key); });
  const source = createServer((req, res) => {
    res.writeHead(302, { Location: 'http://127.0.0.1:' + destination.address().port + req.url });
    res.end();
  });
  try {
    for (const server of [destination, source]) {
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
    }
    // Keep real fetch semantics, routing the initial request to a local fixture.
    const redirect = (url, init) => fetch('http://127.0.0.1:' + source.address().port + new URL(url).pathname, init);
    await assert.rejects(run(change, env, redirect), /fetch failed/);
    await assert.rejects(run(full, env, (url, init) =>
      url === keyFile ? Promise.resolve(new Response(key)) : redirect(url, init)), /fetch failed/);
    assert.equal(hits, 0);
  } finally {
    for (const server of [source, destination]) {
      server.close();
      server.closeAllConnections();
    }
  }
});

test('namespace-aware XML handles CDATA, numeric entities, comments and extension elements', async () => {
  const f = fixture({ [root]: `<s:urlset xmlns:s="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="urn:example">
    <!-- <url><loc>https://other.org/</loc></url> -->
    <s:url><s:loc><![CDATA[https://example.org/a?x=1&y=2]]></s:loc>
    <image:image><image:loc>https://other.org/image</image:loc></image:image></s:url>
    <s:url><s:loc>https://example.org/b?x=1&#38;y=2&#x26;z=3&amp;amp;</s:loc></s:url>
    </s:urlset>` });
  await f.exec(full);
  assert.deepEqual(f.posts[0].urlList, [site + '/a?x=1&y=2', site + '/b?x=1&y=2&z=3&amp;']);
});

test('invalid or cross-origin XML aborts before posting any accumulated pages', async () => {
  for (const value of ['<html/>', '<urlset/>', '<urlset><url/></urlset>',
    '<urlset><url><loc>https://example.org/a</loc></url>', '<!DOCTYPE urlset>' + xml([site]),
    xml([site, 'https://other.org/path']), xml(['https://elsewhere.org/map'], true),
    '<urlset><url><loc>https://example.org/a</loc><loc>https://example.org/b</loc></url></urlset>']) {
    const f = fixture({ [root]: value });
    await assert.rejects(f.exec(full));
    assert.deepEqual(f.posts, []);
  }
});

test('50 child sitemaps are all consumed once even with cycles', async () => {
  const children = Array.from({ length: 50 }, (_, i) => site + '/map-' + i);
  const routes = Object.fromEntries(children.map((url, i) => [url, xml([site + '/page-' + i])]));
  const f = fixture({ ...routes, [root]: xml([root, ...children, ...children], true) });
  await f.exec(full);
  assert.equal(f.reads.length, 52);
  assert.equal(f.posts[0].urlList.length, 50);
});

test('depth and sitemap count limits prevent partial submission', async () => {
  const children = Array.from({ length: 100 }, (_, i) => site + '/map-' + i);
  const routes = Object.fromEntries(children.map(url => [url, xml([site])]));
  for (const deep of [false, true]) {
    if (deep) for (let i = 1; i < 4; i++) routes[children[i]] = xml([children[i + 1]], true);
    const f = fixture({ ...routes, [root]: xml(deep ? children.slice(0, 2) : children, true) });
    await assert.rejects(f.exec(full), /traversal limit/);
    assert.deepEqual(f.posts, []);
  }
});

test('10,001 URLs split correctly and an error stops later batches without retries', async () => {
  const pages = Array.from({ length: 10_001 }, (_, i) => site + '/' + i);
  const routes = { [root]: xml(pages) };
  const ok = fixture(routes, [200, 202]);
  await ok.exec(full);
  assert.deepEqual(ok.posts.map(p => p.urlList.length), [10_000, 1]);
  assert.deepEqual(ok.posts.flatMap(p => p.urlList), pages);
  for (const status of [429, 403, 307, 204, new Error('offline')]) {
    const f = fixture(routes, [status]);
    await assert.rejects(f.exec(full), /Previously accepted URLs: 0/);
    assert.equal(f.posts.length, 1);
  }
  const partial = fixture(routes, [200, 422]);
  await assert.rejects(partial.exec(full), /Previously accepted URLs: 10000/);
});
