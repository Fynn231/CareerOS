import { strict as assert } from 'node:assert';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

const routes = ['', 'quest/', 'tracker/'];

// Inspect the exported HTML offline. Never execute scripts or load linked assets.
export function verifyPages(root, base = '/CareerOS') {
  const files = readdirSync(root, { recursive: true }).map(name => name.replaceAll('\\', '/'));
  const html = files.filter(file => file.endsWith('.html') &&
    !['404.html', '404/index.html', '_not-found/index.html'].includes(file));
  assert.deepEqual(html.sort(), routes.map(route => route + 'index.html').sort(), 'Unexpected public routes');
  const resources = new Set();
  const destinations = routes.map(route => base + '/' + route);
  for (const route of routes) {
    resources.add(route+'index.html');
    const dom = new JSDOM(readFileSync(join(root, route, 'index.html'), 'utf8'));
    try {
      const doc = dom.window.document;
      assert.equal(doc.querySelectorAll('main').length, 1, 'Expected one main');
      assert.ok(doc.querySelector('h1')?.textContent.trim(), 'Missing page heading');
      assert.ok(doc.querySelector('[aria-label="Current data mode"]')?.textContent.includes('Fictional demo'), 'Missing data mode');
      assert.equal(doc.querySelector('input[type=password], form[action^="http"]'), null, 'Unexpected authentication or external form');
      const links = [...doc.querySelectorAll('a[href]')].map(link => link.getAttribute('href'));
      for (const href of destinations) assert.ok(links.includes(href), 'Missing demo link ' + href);
      for (const href of links) {
        if (href.startsWith('#')) assert.ok(doc.getElementById(href.slice(1)), 'Missing anchor');
        else assert.ok(destinations.includes(href) || /^https:\/\/example\.com\/jobs\/[\w-]+$/.test(href), 'Unexpected demo destination');
      }
      const assets = doc.querySelectorAll('script[src], link[rel=stylesheet], img[src]');
      assert.ok(doc.querySelector('script[src]') && doc.querySelector('link[rel=stylesheet]'), 'Missing runtime assets');
      for (const node of assets) {
        const path = (node.getAttribute('src') ?? node.getAttribute('href')).split('?')[0];
        assert.ok(path.startsWith(base + '/') && !path.includes('..'), 'Unscoped asset');
        const file = path.slice(base.length + 1);
        resources.add(file);
        assert.ok(files.includes(file) && statSync(join(root, file)).size > 0, 'Missing asset ' + file);
      }
    } finally { dom.window.close(); }
  }
  return [...resources];
}
