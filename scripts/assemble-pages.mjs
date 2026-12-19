// Puts the website and the app together for GitHub Pages:
//   dist/pages/       the prerendered website (projects/site), Persian at the root
//   dist/pages/app/   the PWA, built with base href /app/
// plus CNAME for the custom domain, .nojekyll and a 404 page.
import { cpSync, existsSync, readdirSync, rmSync, writeFileSync, copyFileSync } from 'node:fs';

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
// Search engines: every prerendered page, each with its language versions (hreflang).
const origin = `https://${DOMAIN}`;
const pages = readdirSync(site, { recursive: true })
  .map((file) => String(file).replaceAll('\\', '/'))
  .filter((file) => file === 'index.html' || file.endsWith('/index.html'))
  .map((file) => file.slice(0, -'index.html'.length));
const languages = { fa: '', en: 'en/', de: 'de/' };
const page = (path) => path.replace(/^(en|de)\//, '');
const pagePaths = new Set(pages);
const urls = [...new Set(pages.map(page))].sort().flatMap((p) => {
  const variants = Object.entries(languages).filter(([, prefix]) => pagePaths.has(prefix + p));
  return variants.map(([, prefix]) => {
    const links = variants
      .map(
        ([l, pre]) =>
          `    <xhtml:link rel="alternate" hreflang="${l}" href="${origin}/${pre}${p}"/>`,
      )
      .concat(
        pagePaths.has(p)
          ? [`    <xhtml:link rel="alternate" hreflang="x-default" href="${origin}/${p}"/>`]
          : [],
      )
      .join('\n');
    return `  <url>\n    <loc>${origin}/${prefix}${p}</loc>\n${links}\n  </url>`;
  });
});
urls.push(`  <url>\n    <loc>${origin}/app/</loc>\n  </url>`);
writeFileSync(
  `${out}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`,
);
writeFileSync(`${out}/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);
// Unknown paths get the Persian home page instead of GitHub's generic 404.
copyFileSync(`${site}/index.html`, `${out}/404.html`);
console.log(`assemble-pages: website and app are in ${out}/ for ${DOMAIN}`);
