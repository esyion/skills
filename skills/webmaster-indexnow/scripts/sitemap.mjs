import { SaxesParser } from 'saxes';

// Only accept the direct <loc> of a sitemap entry, never an extension such as image:loc.
export function parseSitemap(xml) {
  const parser = new SaxesParser({ xmlns: true });
  const locations = [];
  let depth = 0;
  let namespace;
  let index;
  let location;
  let reading = false;

  parser.on('doctype', () => { throw new Error('DOCTYPE is not supported'); });
  parser.on('opentag', ({ local, uri }) => {
    depth++;
    if (depth === 1) {
      if (!['urlset', 'sitemapindex'].includes(local) ||
          !['', 'http://www.sitemaps.org/schemas/sitemap/0.9'].includes(uri)) {
        throw new Error('Expected a sitemap urlset or sitemapindex');
      }
      namespace = uri;
      index = local === 'sitemapindex';
    } else if (depth === 2) {
      if (uri !== namespace || local !== (index ? 'sitemap' : 'url')) throw new Error('Invalid sitemap entry');
      location = undefined;
    } else if (depth === 3 && uri === namespace && local === 'loc') {
      if (location !== undefined) throw new Error('Duplicate loc');
      reading = true;
      location = '';
    } else if (reading) {
      throw new Error('Nested markup in loc');
    }
  });
  function append(text) {
    if (reading) location += text;
  }
  parser.on('text', append);
  parser.on('cdata', append);
  parser.on('closetag', () => {
    if (depth === 3) reading = false;
    if (depth === 2) {
      if (!location?.trim()) throw new Error('Missing loc');
      if (locations.length >= 50_000) throw new Error('Too many sitemap entries');
      locations.push(location.trim());
    }
    depth--;
  });
  parser.write(xml).close();
  if (!locations.length) throw new Error('Empty sitemap');
  return { index, locations };
}
