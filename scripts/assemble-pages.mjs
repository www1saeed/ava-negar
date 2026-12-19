// Puts the website and the app together for GitHub Pages:
//   dist/pages/       the prerendered website (projects/site), Persian at the root
//   dist/pages/app/   the PWA, built with base href /app/
// plus CNAME for the custom domain, .nojekyll and a 404 page.
import {
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
  copyFileSync,
} from 'node:fs';
import { defaultTreeAdapter, parse, serialize } from 'parse5';

const DOMAIN = 'ava.1irani.com';
const out = 'dist/pages';
const site = 'dist/site/browser';
const app = 'dist/ava/browser';
const languages = { fa: '', en: 'en/', de: 'de/' };

for (const dir of [site, app]) {
  if (!existsSync(`${dir}/index.html`)) {
    console.error(`assemble-pages: ${dir}/index.html is missing, build it first`);
    process.exit(1);
  }
}

rmSync(out, { recursive: true, force: true });
cpSync(site, out, { recursive: true });
cpSync(app, `${out}/app`, { recursive: true });

// Home pages use native links and FAQ disclosures. Angular remains available on the interactive
// routes, but the prerendered home pages do not need to start it.
function makeHomeStatic(document, path) {
  const enabledStylesheets = new Map();
  function prune(node) {
    if (!node.childNodes) return;
    node.childNodes = node.childNodes.filter((child) => {
      const attr = (name) => child.attrs?.find((item) => item.name === name);
      if (child.tagName === 'script') return attr('type')?.value === 'application/ld+json';
      if (child.tagName === 'link' && attr('rel')?.value === 'modulepreload') return false;
      const cssMedia = attr('data-beasties-media');
      if (child.tagName === 'link' && cssMedia) {
        const media = attr('media');
        if (!media) {
          throw new Error(`${path}: stylesheet ${attr('href')?.value} has no media attribute`);
        }
        media.value = cssMedia.value;
        child.attrs = child.attrs.filter((item) => item !== cssMedia);
        enabledStylesheets.set(attr('href')?.value, media.value);
      }
      if (child.tagName === 'noscript') {
        const [fallback, ...rest] = child.childNodes.filter(
          (item) => item.nodeName !== '#text' || item.value.trim(),
        );
        if (rest.length === 0 && fallback?.tagName === 'link') {
          const attrs = Object.fromEntries(fallback.attrs.map(({ name, value }) => [name, value]));
          if (
            attrs.rel === 'stylesheet' &&
            enabledStylesheets.get(attrs.href) === (attrs.media ?? 'all')
          ) {
            return false;
          }
        }
      }
      prune(child);
      return true;
    });
  }
  prune(document);
}

const websiteFiles = readdirSync(site, { recursive: true })
  .map((file) => String(file).replaceAll('\\', '/'))
  .filter((file) => file === 'index.html' || file.endsWith('/index.html'));
const homeFiles = new Set(Object.values(languages).map((prefix) => `${prefix}index.html`));
const mediaFiles = readdirSync(`${site}/media`);
const regularFonts = Object.fromEntries(
  ['arabic', 'latin'].map((subset) => {
    const matches = mediaFiles.filter(
      (file) => file.startsWith(`vazirmatn-${subset}-400-normal-`) && file.endsWith('.woff2'),
    );
    if (matches.length !== 1) {
      throw new Error(`Expected one built Vazirmatn ${subset} 400 WOFF2, found ${matches.length}`);
    }
    return [subset, `/media/${matches[0]}`];
  }),
);

for (const file of websiteFiles) {
  const path = `${out}/${file}`;
  const isHome = homeFiles.has(file);
  const document = parse(readFileSync(path, 'utf8'), { scriptingEnabled: !isHome });
  if (isHome) makeHomeStatic(document, path);

  const html = document.childNodes.find((node) => node.tagName === 'html');
  const head = html.childNodes.find((node) => node.tagName === 'head');
  const lang = html.attrs.find((attribute) => attribute.name === 'lang')?.value;
  const href = regularFonts[lang === 'fa' ? 'arabic' : 'latin'];
  const preload = defaultTreeAdapter.createElement('link', html.namespaceURI, [
    { name: 'rel', value: 'preload' },
    { name: 'as', value: 'font' },
    { name: 'type', value: 'font/woff2' },
    { name: 'href', value: href },
    { name: 'crossorigin', value: '' },
  ]);
  const firstStyle = head.childNodes.find(
    (node) =>
      node.tagName === 'style' ||
      (node.tagName === 'link' &&
        node.attrs.some(
          (attribute) => attribute.name === 'rel' && attribute.value === 'stylesheet',
        )),
  );
  if (firstStyle) defaultTreeAdapter.insertBefore(head, preload, firstStyle);
  else defaultTreeAdapter.appendChild(head, preload);
  writeFileSync(path, serialize(document, { scriptingEnabled: !isHome }));
}

writeFileSync(`${out}/CNAME`, `${DOMAIN}\n`);
// Without it, GitHub Pages runs Jekyll, which drops files and folders starting with "_".
writeFileSync(`${out}/.nojekyll`, '');
// Search engines: every prerendered page, each with its language versions (hreflang).
const origin = `https://${DOMAIN}`;
const pages = websiteFiles.map((file) => file.slice(0, -'index.html'.length));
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
copyFileSync(`${out}/index.html`, `${out}/404.html`);
console.log(`assemble-pages: website and app are in ${out}/ for ${DOMAIN}`);
