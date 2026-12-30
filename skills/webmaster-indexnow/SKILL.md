---
name: webmaster-indexnow
description: >-
  Configure canonical www/apex hosts, Google Search Console, Bing Webmaster
  Tools and Yandex Webmaster verification, or IndexNow change notifications
  for Next.js App Router sites. Use for ownership verification, webmaster
  meta tags, sitemap submission, CMS hooks, or IndexNow previews and submissions.
---

# Webmaster verification and IndexNow

Handle only the requested operations and platforms. A request to configure a
site does not authorize deployment, DNS changes, console submissions, scans,
or sending URLs. Before each external change, check that the user authorized
that operation for the specific site and scope. Ask if unclear. Never infer
permission for a site-wide submission from permission to submit individual URLs.

## Canonical host

Identify the production HTTPS origin from the site's config, redirects and
user preference. Resolve conflicts before changing public URLs. Check both
the root and a nested path for a permanent 301/308 redirect from the alternate
host, preserving path and query. Flag temporary redirects and loops.
Align canonical links, sitemap, metadata, public links and production URL
settings. Review auth allowlists and internal references separately.

## Ownership verification

- **Google Search Console** — determine the property type first. A Domain
  property requires DNS verification. Use the provider's verification flow
  or the exact TXT/CNAME record supplied by Google and confirm propagation.
  For a URL-prefix property, match the protocol and host, then use the
  supplied HTML tag or verification file. Keep the proof after verification.
  See [Google's verification methods](https://support.google.com/webmasters/answer/9008080).
- **Bing Webmaster Tools / Yandex Webmaster** — use the token or file issued
  for the canonical site. Only add the requested provider's proof.

For an App Router site, merge the relevant fields into the existing public
homepage metadata or `generateMetadata`. Preserve existing tokens and check
for overrides in child routes. Replace placeholders with supplied values.

```ts
verification: {
  google: '<GOOGLE_URL_PREFIX_TOKEN>',
  yandex: '<YANDEX_TOKEN>',
  other: { 'msvalidate.01': '<BING_TOKEN>' },
}
```

For file verification, place the exact file in `public/`. Exclude verification
paths from authentication and locale rewrites in middleware or proxy.
Run the project's typecheck, lint, tests and build. Check the served homepage
HTML for the exact verification tags, including dynamic or localized routes.
After an authorized deployment, verify the live response before completing
verification in the console. For files, require a direct 200 and correct body.

When requested, submit the canonical sitemap to each verified console and
inspect the homepage and one representative detail page. Keep Google Search
Console sitemap submission separate from IndexNow.

## CMS notifications

IndexNow signals recently added, changed, moved or deleted public URLs.
Acceptance does not guarantee indexing. For historical inventory maintain
an XML sitemap with accurate `lastmod`. Reserve full-site notification for
an actual site-wide change such as a migration or redesign.
See the [IndexNow FAQ](https://www.indexnow.org/faq) and
[protocol](https://www.indexnow.org/documentation).

1. Publish the public key as `public/<KEY>.txt` containing only the key
   (8–128 ASCII letters, digits or hyphens). Verify the direct HTTPS response
   at the canonical root. Exempt the file from rewrites and redirects.
2. For **Next.js 15.1+ or 16 App Router**, copy
   [the TypeScript template](./references/indexnow-template.ts) into a server
   module. Adapt `getSiteUrl()` to return the configured canonical origin,
   never a request-derived host. Adapt `LIVE_LOCALES` and `localizePath`
   to return root-relative public paths. For a single-language site use one
   locale and an identity path function. Earlier Next.js releases lack stable
   [after()](https://nextjs.org/docs/app/api-reference/functions/after).
   Use an existing background job there or discuss an upgrade first.
3. Document empty placeholders in the project's sample environment file.
   Set `INDEXNOW_KEY` and `INDEXNOW_PRODUCTION_ORIGIN=https://example.com`
   only in production. Pin the latter independently of preview URLs. The
   template requires `NODE_ENV=production` and `VERCEL_ENV=production` on
   Vercel. On other platforms supply `INDEXNOW_ENV=production` only in the
   production deployment. Adapt the environment check for the host if needed.
   Apply environment changes at the next authorized deployment.
4. Call `scheduleIndexNow(['/posts/hello'], ['zh'])` in the authenticated
   mutation Route Handler only after a successful commit and cache invalidation.
   Skip drafts, private pages, no-op saves and unchanged translations. Omit
   the locale argument only when **all** live locales changed. Include affected
   lists only if their public output changed. Capture the old public path
   before deletion or a slug change, and include the new path on moves.
   Never derive a deleted public slug from an internal CMS ID.
5. Test preview and missing configuration with zero POSTs, changed locales,
   deduplication, HTTP failures and timeouts. The template sends sequential
   batches of up to 10,000 URLs after the response. This is best-effort.
   Use a durable job for bulk work or guaranteed delivery.

## Manual preview and submission

Use [the CLI](./scripts/indexnow-push.mjs) from the installed skill's
`scripts/` directory with a supported Node.js LTS release. Set
`NEXT_PUBLIC_SITE_URL` and `INDEXNOW_KEY` for this shell or pass `--site`
and `--key`. Verify the intended site and the public URLs first.
Previews perform live GETs for the key and selected sitemaps. They never POST.
For a fully offline check use the repository tests.

```bash
node indexnow-push.mjs --url https://example.com/posts/hello --dry-run
```

Repeat `--url` for multiple changes. Supply the final localized public URLs.
The CLI does not expand locales. Manual previews print each URL including its
query string, so exclude tokens and private links. Check the origin and count.
For an authorized live submission, set
`INDEXNOW_PRODUCTION_ORIGIN` to the independently confirmed canonical origin
and replace `--dry-run` with `--submit`. Omission of both flags is a preview.

Only for an explicitly requested site-wide change, install the locked XML
parser in a writable copy of the scripts directory and preview the full scope.

```bash
npm ci --ignore-scripts
node indexnow-push.mjs --full-site --dry-run
```

Use `--sitemap https://example.com/custom.xml` to override the default
`/sitemap.xml`. Full-site previews show the count and a sample of paths.
The CLI expects UTF-8 XML, direct 200 responses and same-origin
URLs. It rejects redirects, mixed origins, DTDs, malformed files and empty
maps. Limits are 50 MiB and 50,000 entries per file, 100 files including
the root, three levels below the root and 250,000 unique URLs. If validation
fails, no batch is sent. Resolve the error or select the affected URLs.
Confirm the site-wide scope is still authorized before using `--full-site --submit`.

Report 200 as accepted and 202 as key verification pending. Stop on failure.
For 400/422 check payload, host and URL scope. For 403 verify the key file.
For 429 back off. On timeouts, the last batch's outcome may be unknown.
Check accepted counts and provider reports before retrying any subset.
