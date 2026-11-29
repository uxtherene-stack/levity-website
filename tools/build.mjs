// Build: design files → React modules → prerendered HTML in dist/, homepage hydrated on the client.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as esbuild from 'esbuild';

const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
const DESIGN = path.join(ROOT, 'design');
const GEN = path.join(ROOT, 'src/pages');
const DIST = path.join(ROOT, 'dist');
const PAGES = [
  { name: 'Main', file: 'Main.dc.html', route: '/', hydrate: true, extraScripts: ['/assets/77b7ff12d6133bc67e8f415004e68baf.js'] },
  { name: 'Privacy', file: 'Privacy.dc.html', route: '/privacy' },
  { name: 'Terms', file: 'Terms.dc.html', route: '/terms' },
  { name: 'Complaints', file: 'Complaints.dc.html', route: '/complaints' },
];
const SITE = process.env.SITE_URL || 'https://levity.org.au';
const DESCRIPTION = 'The Levity Organisation is a registered environmental charity in the Northern Rivers of NSW, working on the health of land and the communities that depend on it.';

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
fs.cpSync(path.join(ROOT, 'public'), DIST, { recursive: true });

// 1. compile each design file
for (const p of PAGES) execFileSync('node', [path.join(ROOT, 'tools/dc2react.mjs'), path.join(DESIGN, p.file), path.join(GEN, p.name + '.js'), p.name], { stdio: 'inherit' });

// 2. bundle a server renderer and the client app
const define = {
  'process.env.NODE_ENV': '"production"',
  'process.env.KLAVIYO_PUBLIC_KEY': JSON.stringify(process.env.KLAVIYO_PUBLIC_KEY || ''),
  'process.env.KLAVIYO_LIST_ID': JSON.stringify(process.env.KLAVIYO_LIST_ID || ''),
};
const ssrEntry = path.join(ROOT, '.ssr-entry.mjs');
fs.writeFileSync(ssrEntry, PAGES.map(p => `export { default as ${p.name}, meta as ${p.name}Meta } from './src/pages/${p.name}.js';`).join('\n') + `\nexport { renderToString, renderToStaticMarkup } from 'react-dom/server';\nexport { createElement } from 'react';\n`);
await esbuild.build({ entryPoints: [ssrEntry], bundle: true, platform: 'node', format: 'esm', outfile: path.join(ROOT, '.ssr.mjs'), define, packages: 'external', logLevel: 'warning' });
const ssr = await import(path.join(ROOT, '.ssr.mjs') + '?t=' + Date.now());

const hydrated = PAGES.filter(p => p.hydrate);
const clientRes = await esbuild.build({
  entryPoints: Object.fromEntries(hydrated.map(p => [p.name.toLowerCase(), path.join(ROOT, `src/client-${p.name}.js`)])),
  bundle: true, minify: true, format: 'esm', splitting: true, outdir: path.join(DIST, 'js'), entryNames: '[name]-[hash]', chunkNames: 'chunk-[hash]',
  define, metafile: true, logLevel: 'warning', target: ['es2020'],
  // Preact runs the same class components at a fraction of React's size
  alias: { 'react': 'preact/compat', 'react-dom/client': 'preact/compat/client', 'react-dom': 'preact/compat', 'react/jsx-runtime': 'preact/jsx-runtime' },
});
const outOf = name => Object.keys(clientRes.metafile.outputs).find(f => path.basename(f).startsWith(name.toLowerCase() + '-') && f.endsWith('.js'));

// 3. CSS per page (minified)
const cssFor = async name => {
  const raw = fs.readFileSync(path.join(ROOT, 'src/fonts.css'), 'utf8') + fs.readFileSync(path.join(GEN, name + '.css'), 'utf8');
  const r = await esbuild.transform(raw, { loader: 'css', minify: true, target: ['safari15', 'ios15', 'chrome100', 'firefox100'] });
  const file = `css/${name.toLowerCase()}-${hash(r.code)}.css`;
  fs.mkdirSync(path.join(DIST, 'css'), { recursive: true });
  fs.writeFileSync(path.join(DIST, file), r.code);
  return '/' + file;
};
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

// 4. render each page
for (const p of PAGES) {
  const C = ssr[p.name], meta = ssr[p.name + 'Meta'];
  const el = ssr.createElement(C, meta.defaults);
  const html = p.hydrate ? ssr.renderToString(el) : ssr.renderToStaticMarkup(el);
  const cssHref = await cssFor(p.name);
  const js = p.hydrate ? '/' + path.relative(DIST, path.join(ROOT, outOf(p.name))) : null;
  const canonical = SITE + (p.route === '/' ? '/' : p.route);
  const doc = `<!doctype html>
<html lang="${meta.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${meta.title}</title>
<meta name="description" content="${DESCRIPTION}">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:title" content="${meta.title}">
<meta property="og:description" content="${DESCRIPTION}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE}/assets/ddaec0e3804232e119b8ffdf88a1a869.jpg">
<meta name="theme-color" content="#F7F4EE">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/gloock-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/figtree-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${cssHref}">
${js ? `<link rel="modulepreload" href="${js}">` : ''}
</head>
<body>
<div id="root">${html}</div>
${js ? `<script type="module" src="${js}"></script>` : ''}
${(p.extraScripts || []).map(s => `<script src="${s}" defer></script>`).join('\n')}
</body>
</html>
`;
  const outDir = p.route === '/' ? DIST : path.join(DIST, p.route.slice(1));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.html'), doc);
  console.log('rendered', p.route, (doc.length / 1024).toFixed(0) + ' KB');
}
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${PAGES.map(p => `  <url><loc>${SITE}${p.route === '/' ? '/' : p.route}</loc></url>`).join('\n')}\n</urlset>\n`);
fs.rmSync(ssrEntry); fs.rmSync(path.join(ROOT, '.ssr.mjs'));
console.log('done');
