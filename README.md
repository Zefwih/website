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
```

## Editing

Every page is a complete HTML file: edit text directly in it.

The shared header, footer and `<head>` live in `partials/`. Each page contains marked regions (`<!-- @header --> … <!-- /@header -->`), which are filled by:

```bash
python3 tools/build.py
```

The script (Python 3.9+, no dependencies) also:
- builds each page's SEO/social tags from its `<title>`, `<meta name="description">` and optional `<meta name="x-og-image">`;
- adds a content hash to the CSS/JS URLs (`site.css?v=…`), so browsers pick up changes despite long caching;
- regenerates `sitemap.xml`.

Run it after changing anything in `partials/`, `assets/css/site.css` or `assets/js/site.js`, or after adding a page.

New page: copy a similar page, change title/description/content, run the build.

## Local preview

```bash
python3 -m http.server 8787
```

Open http://localhost:8787. Paths are root-absolute (`/assets/…`), so opening the files via `file://` won't work.

## Deploy

Upload the whole folder to any static host; `partials/`, `tools/` and `README.md` are not needed online.

- **Apache / shared hosting** (IONOS, Strato, All-Inkl …): `.htaccess` handles HTTPS + non-www, 301 redirects from the old WordPress URLs, the 404 page, caching and security headers.
- **Netlify / Cloudflare Pages**: `_redirects` contains the same 301 redirects.

Old URL → new URL:

| Old | New |
| --- | --- |
| /the-social-engineer/ | /projects/the-social-engineer/ |
| /neon-music-drums/ | /projects/neon-music-drums/ |
| /fainance-democratized/ | /projects/fainance-democratized/ |
| /empathy-workshop/ | /workshops/empathy/ |
| /inclusive-design-workshop/ | /workshops/inclusive-design/ |
| /ai-workshop-for-companies/ | /workshops/ai-for-companies/ |
| /gamification-workshop/ | /workshops/gamification/ |
| /social-engineering-awareness-training/ | /workshops/social-engineering/ |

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
- **To review:** the privacy policy text is carried over unchanged from the old site. It still describes Google Analytics and a newsletter, which this site no longer uses, and it should be updated. The legal notice still cites § 5 TMG, which has been replaced by § 5 DDG, and links the EU ODR platform, which was discontinued in July 2025.
