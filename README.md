# zefwih.com

Static, dependency-free rebuild of the Zefwih website: plain HTML, one stylesheet and one script. No framework, no build step required to deploy, and no third-party requests until a visitor explicitly clicks a YouTube video.

## Structure

```
/                               Home
/services/                      Consulting · Ideation · Prototyping (detail sections)
/workshops/                     Workshop overview + custom HCI workshop
/workshops/empathy/
/workshops/inclusive-design/
/workshops/ai-for-companies/
/workshops/gamification/
/workshops/social-engineering/
/games/                         Zefwih Games (orange theme)
/pacata/                        Pacata app (English); German at /pacata/de/
/pacata/support/                Pacata help; German at /pacata/de/support/
/pacata/privacy/                Pacata privacy policy; German at /pacata/datenschutz/ (linked from the app stores)
/leseprobe/                     Sample article from the Pacata store screenshots (standalone, noindex)
/projects/the-social-engineer/
/projects/neon-music-drums/
/projects/fainance-democratized/
/about/                         About, team bios, awards
/contact/
/legal-notice/                  EN / DE tabs
/privacy-policy/                EN / DE tabs
/404.html

assets/css/site.css             Design system (tokens, components, themes)
assets/js/site.js               Interactions (nav, reveals, counters, lightbox, tabs, forms, hero canvas)
assets/img/                     Images (WebP), logos, icons
assets/og/                      1200×630 social preview images (JPG)
assets/icons/                   Favicons + sprite.svg (all UI icons)
assets/fonts/                   Geist, Geist Mono, Instrument Serif (self-hosted)
assets/docs/                    PDFs (TSE controller sheet, pitch slides)
partials/                       Shared <head>, header and footer
tools/build.py                  Syncs partials into every page + writes sitemap.xml
tools/images.py                 Smaller copies and blurred previews of images; redraws SVG illustrations as pictures
```

## Editing

Every page is a complete HTML file: edit text directly in it.

The shared header, footer and `<head>` live in `partials/`. Each page contains marked regions (`<!-- @header --> … <!-- /@header -->`), which are filled by:

```bash
python3 tools/build.py
```

The script (Python 3.9+, no dependencies) also:
- gives images their smaller copies and blurred previews (after adding or changing an image: put `sizes="…"` on the `<img>` and run `python3 tools/images.py` first);
- builds each page's SEO/social tags from its `<title>`, `<meta name="description">` and optional `<meta name="x-og-image">`;
- adds a content hash to the CSS/JS URLs (`site.css?v=…`), so browsers pick up changes despite long caching;
- regenerates `sitemap.xml`.

Run it after changing anything in `partials/`, `assets/css/site.css` or `assets/js/site.js`, or after adding a page.

New page: copy a similar page, change title/description/content, run the build.

## Local preview

```bash
python3 tools/serve.py
```

Open http://localhost:8787 (the server sends no-cache headers, so edits show on reload).
`python3 tools/dist.py && python3 tools/serve.py 8788 dist` previews exactly what gets published. Paths are root-absolute (`/assets/…`), so opening the files via `file://` won't work.

## Deploy

The site is live at **https://zefwih.com**, published with **GitHub Pages** since 10 December 2026. Every push to `site-rebuild` runs `.github/workflows/pages.yml`, which builds the site with `python3 tools/dist.py` and publishes the `dist/` folder.

`dist/` holds only what goes online: `partials/`, `tools/`, `README.md`, `_redirects` and the git files stay out (the list is in `tools/deploy-exclude.txt`). GitHub Pages ignores `.htaccess`, so `dist.py` also writes a small forwarding page for every old WordPress URL in `_redirects`.

The pages use root paths (`/assets/…`), so the site only works at the top of a domain. The default address `zefwih.github.io/website/` shows the pages without styles; use a custom domain.

### Setup (once)

1. **GitHub → repository → Settings → Pages**: under *Build and deployment*, set *Source* to **GitHub Actions**. Then re-run the latest *Publish site* workflow (Actions tab) or push a commit.
2. **Test address first**: at IONOS (*Domains & SSL → zefwih.com → DNS*) add a `CNAME` record `new` → `zefwih.github.io`. In *Settings → Pages*, enter `new.zefwih.com` as the custom domain, wait for the DNS check, then tick **Enforce HTTPS** once offered (can take a while).
3. Check `https://new.zefwih.com`: a few pages, a made-up URL (should show the 404 page) and a few old links from the table below.
4. Recommended: verify the domain for the organization (*Organization settings → Pages → Add a domain*, one `TXT` record at IONOS), so no other GitHub account can claim it.

### Going live on zefwih.com (done on 10 December 2026)

5. In *Settings → Pages*, change the custom domain to `zefwih.com` first, so no other GitHub account can claim the domain while the DNS changes. The test address `new.zefwih.com` stops working at that moment (GitHub serves one custom domain per site).
6. At IONOS, in the DNS settings of `zefwih.com`, replace the web records (leave `MX`, `SPF`/`TXT` and other mail records untouched):
   - `A` `@` → `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `AAAA` `@` → `2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153` (remove IONOS's own `AAAA` record, otherwise IPv6 visitors still reach the old site)
   - `CNAME` `www` → `zefwih.github.io` (replaces the old `A` record; GitHub then forwards `www.zefwih.com` to `zefwih.com`)
   - delete the test record `new`
7. Wait for *DNS check successful* in *Settings → Pages*, then tick **Enforce HTTPS** once offered. If the check still says *in progress* after an hour although the records already resolve (`dig +short zefwih.com`), click **Remove**, enter `zefwih.com` again and **Save**: that restarts the check, and on launch day the certificate followed within a minute. Right after enforcing HTTPS, `http://zefwih.com/` can keep loading without the redirect for up to 10 minutes (GitHub's cache).
8. Check `https://zefwih.com`, `http://www.zefwih.com` (should end on `https://zefwih.com`), old links, and send a test e-mail to confirm mail still arrives.
9. There is no way back to the old web hosting: IONOS now only handles mail and DNS. To undo a bad update, revert its commit and push.

### Every update

Commit and push to `site-rebuild`; the *Publish site* workflow runs and the change is live a minute or two later.

### Other hosts

`.htaccess` (Apache shared hosting) and `_redirects` (Netlify, Cloudflare Pages) carry the same redirects as real 301s, for a move to another host.

Old URL → new URL. Keep these: store pages and search results still use them. Neon Music Drums on Steam links to `/neon-music-drums/`, and the itch.io page links to `games.zefwih.com` (its own small repo, `Zefwih/zefwih-games-redirect`).

| Old | New |
| --- | --- |
| /home/ | / |
| /the-social-engineer/ | /projects/the-social-engineer/ |
| /neon-music-drums/ | /projects/neon-music-drums/ |
| /fainance-democratized/ | /projects/fainance-democratized/ |
| /empathy-workshop/ | /workshops/empathy/ |
| /inclusive-design-workshop/ | /workshops/inclusive-design/ |
| /ai-workshop-for-companies/ | /workshops/ai-for-companies/ |
| /gamification-workshop/ | /workshops/gamification/ |
| /social-engineering-awareness-training/ | /workshops/social-engineering/ |
| /stories/logistics/ | /projects/argus/ |
| games.zefwih.com | /games/ |

## Contact forms

Forms use `<form data-contact>`.

- **Default (no backend):** on submit, the visitor's email app opens with a pre-filled message to contact@zefwih.com, with the subject taken from `data-topic`.
- **With a backend:** add `data-endpoint="https://…"` to the form (for example Formspree, Basin, Web3Forms, or your own function). The form then POSTs JSON `{name, email, message, consent, topic}` and shows a success or error message inline.

A hidden honeypot field (`website`) filters simple bots.

## Privacy / GDPR

- Fonts are self-hosted: there are no Google Fonts calls.
- No analytics, cookies or trackers are included.
- YouTube videos are click-to-load facades (local thumbnail → `youtube-nocookie.com` embed only after a click).
- Steam and Google Forms iframes were replaced with plain links.
- **Legal pages:** the privacy policy describes the site as published on GitHub Pages: no cookies or analytics, YouTube only after a click, accessibility settings in the browser's local storage. Update the policy whenever hosting or embedded services change.
