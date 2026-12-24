import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { getPageKey, pageLoaders } from '../src/pageLoaders.js';
import { CONTENT_TITLES, PAGE_TITLES, PORTFOLIO_PAGES } from '../src/utils/routes.js';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
const STATIC_IMPORT = /^(?:import|export)\s(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;

const resolveFile = async (base) => {
  for (const extension of ['', '.js', '.jsx']) {
    const found = await access(base + extension).then(
      () => true,
      () => false,
    );
    if (found) return base + extension;
  }
  throw new Error(`Unresolved import: ${base}`);
};

/** Everything a browser must download before the entry can run; dynamic imports are excluded. */
async function collectStaticImports(entry) {
  const files = new Set();
  const packages = new Set();
  const pending = [path.join(src, entry)];
  while (pending.length) {
    const file = pending.pop();
    const name = path.relative(src, file).replaceAll('\\', '/');
    if (files.has(name)) continue;
    files.add(name);
    if (!/\.jsx?$/.test(file)) continue;
    for (const [, specifier] of (await readFile(file, 'utf8')).matchAll(STATIC_IMPORT)) {
      if (specifier.startsWith('.'))
        pending.push(await resolveFile(path.resolve(path.dirname(file), specifier)));
      else packages.add(specifier);
    }
  }
  return { files: [...files], packages: [...packages] };
}

describe('initial loading boundaries', () => {
  it.each(['main.jsx', 'pages/PortfolioPage.jsx'])(
    'keeps the classic site and its data out of %s',
    async (entry) => {
      const { files, packages } = await collectStaticImports(entry);
      expect(files.length).toBeGreaterThan(5);
      expect(packages).toContain('react');
      expect(packages).not.toContain('framer-motion');
      expect(packages).not.toContain('three');
      for (const file of ['App.jsx', 'constants.js', 'data/links.js', 'data/songs.js'])
        expect(files).not.toContain(file);
    },
  );

  it('loads the work data only with the WORKS page', async () => {
    expect((await collectStaticImports('pages/WorksPage.jsx')).files).toContain('constants.js');
    for (const entry of ['App.jsx', 'pages/LinksPage.jsx', 'pages/ContentsPage.jsx'])
      expect((await collectStaticImports(entry)).files).not.toContain('constants.js');
  });

  it('has a loader for every classic route and none for the portfolio', () => {
    const contentPaths = Object.keys(CONTENT_TITLES).map((id) => `/contents/${id}`);
    for (const pathname of [...Object.keys(PAGE_TITLES), ...contentPaths, '/works/', '/unknown']) {
      const isPortfolio = pathname in PORTFOLIO_PAGES || pathname === '/portfolio/about';
      expect(Boolean(pageLoaders[getPageKey(pathname)]), pathname).toBe(!isPortfolio);
    }
    expect(getPageKey('/')).toBe('home');
    expect(getPageKey('/contents/pop-vector-player')).toBe('contents');
    expect(getPageKey('/contents/unknown')).toBe('notFound');
  });
});
