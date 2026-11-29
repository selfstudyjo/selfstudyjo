// After `vite build`: give every static route its own HTML file.
//
// GitHub Pages has no SPA fallback, so a deep link such as /hardware-studio was
// served by 404.html - the app worked, but the browser logged
// "GET /hardware-studio 404 (Not Found)" and crawlers saw a 404. Pages serves
// /hardware-studio from hardware-studio.html with a 200, so each static route
// (no `:param`, no `*`) gets a copy of index.html. 404.html stays for the rest.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const dist = 'dist';
const index = join(dist, 'index.html');
copyFileSync(index, join(dist, '404.html'));
const html = readFileSync(index, 'utf8');
const router = readFileSync('src/router/index.ts', 'utf8');
const paths = new Set();
for (const m of router.matchAll(/path:\s*'([^']*)'/g)) {
    const p = m[1].replace(/^\/+|\/+$/g, '');
    if (!p || p.includes(':') || p.includes('*') || p.includes('(')) continue;
    if (!/^[a-z0-9][a-z0-9/_-]*$/i.test(p)) continue;
    paths.add(p);
}
for (const p of paths) {
    const file = join(dist, `${p}.html`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, html);
}
console.log(`spa-pages: ${paths.size} route pages + 404.html`);
