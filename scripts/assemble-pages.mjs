// Puts the website and the app together for GitHub Pages:
//   dist/pages/       the prerendered website (projects/site), Persian at the root
//   dist/pages/app/   the PWA, built with base href /app/
// plus CNAME for the custom domain, .nojekyll and a 404 page.
import { cpSync, existsSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';

const DOMAIN = 'ava.1irani.com';
const out = 'dist/pages';
const site = 'dist/site/browser';
const app = 'dist/ava/browser';

for (const dir of [site, app]) {
  if (!existsSync(`${dir}/index.html`)) {
    console.error(`assemble-pages: ${dir}/index.html is missing, build it first`);
    process.exit(1);
  }
}

rmSync(out, { recursive: true, force: true });
cpSync(site, out, { recursive: true });
cpSync(app, `${out}/app`, { recursive: true });
writeFileSync(`${out}/CNAME`, `${DOMAIN}\n`);
// Without it, GitHub Pages runs Jekyll, which drops files and folders starting with "_".
writeFileSync(`${out}/.nojekyll`, '');
// Unknown paths get the Persian home page instead of GitHub's generic 404.
copyFileSync(`${site}/index.html`, `${out}/404.html`);
console.log(`assemble-pages: website and app are in ${out}/ for ${DOMAIN}`);
