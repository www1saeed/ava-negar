# Website and PWA cache policy

Keep GitHub Pages and accept its ten-minute HTTP cache lifetime for [issue #63](https://github.com/www1saeed/ava-negar/issues/63). The published homepages have no application JavaScript, and their two content images transfer 14,081 bytes on mobile and 7,420 bytes on desktop in the production PageSpeed report. Under `/app/`, the service worker already caches the app shell, fonts and recognition engine for offline use. The savings indicated for the marketing homepage do not justify adding an edge proxy or moving hosts at present. [Mobile PageSpeed report](https://pagespeed.web.dev/analysis/https-ava-1irani-com/9ijw2wrzpoj2b7jtg63m37?form_factor=mobile) · [Desktop PageSpeed report](https://pagespeed.web.dev/analysis/https-ava-1irani-com/9ijw2wrzpoj2b7jtg63m37?form_factor=desktop)

## Production verification

On December 19, 2026, after Pages deployed `e08a1d5`, `curl -I` returned `Cache-Control: max-age=600` and an ETag for every sampled URL. The sample covered the homepage, sitemap, `/app/`, `/app/index.html`, `/app/ngsw.json`, content-hashed website CSS, JavaScript and Vazirmatn font, content-hashed PWA JavaScript, and a WebP image. A conditional GET with the stylesheet's current ETag returned `304 Not Modified` with a zero-byte body. Revalidation still costs a network round trip. The stylesheet and hero image had different ETag suffixes but shared the `6b26fded` prefix and the same `Last-Modified` timestamp. Redeploying can change these validators even for an unchanged content-hashed file, so a returning browser may have to fetch its bytes again. [Pages deployment](https://github.com/www1saeed/ava-negar/actions/runs/50544787278)

```sh
curl -I https://ava.1irani.com/
curl -I https://ava.1irani.com/app/ngsw.json
curl -I https://ava.1irani.com/styles-MYB5ZQAM.css
```

Use the stylesheet name from the current homepage when repeating the check. The PageSpeed cache-lifetime insight remains present and estimates savings of 90 KiB on mobile and 84 KiB on desktop. The estimate describes the audit's cache model. The conditional request above measures a separate warm-cache revalidation case. [Mobile cache audit](https://pagespeed.web.dev/analysis/https-ava-1irani-com/9ijw2wrzpoj2b7jtg63m37?form_factor=mobile) · [Desktop cache audit](https://pagespeed.web.dev/analysis/https-ava-1irani-com/9ijw2wrzpoj2b7jtg63m37?form_factor=desktop)

## Hosting constraints

GitHub Pages does not accept repository-defined HTTP response headers. If hosting changes, a one-year immutable policy belongs only on URLs whose filenames change with their bytes, such as content-hashed bundles and fonts. Keep site HTML, `/app/`, `/app/index.html`, `/app/ngsw.json`, service-worker scripts, the sitemap, and fixed-name images short-lived or revalidatable. Verify the replacement headers and a PWA update across two deployments before adopting that policy. [GitHub Pages custom-header guidance](https://github.com/orgs/community/discussions/54257)
