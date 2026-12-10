#!/usr/bin/env python3
"""
Sync shared partials into every page and regenerate sitemap.xml.

Every page is plain, deployable HTML. Shared regions are marked like this:

    <!-- @head --> ... <!-- /@head -->
    <!-- @header --> ... <!-- /@header -->
    <!-- @footer --> ... <!-- /@footer -->

Edit partials/*.html, then run:

    python3 tools/build.py

The head region is filled from partials/head.html, using the page's own
<title> and <meta name="description">. To use a custom social image on a
page, add <meta name="x-og-image" content="/assets/img/....webp"> next to
its description (outside the region). Pages with
<meta name="x-brand" content="games"> get the Zefwih Games logo in the
header and footer.

CSS/JS URLs get a ?v=<content hash> so long browser caching stays safe:
re-run the build after editing assets/css/site.css or assets/js/site.js.
"""
from __future__ import annotations

import hashlib
import html
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PARTIALS = ROOT / "partials"
SITE_URL = "https://zefwih.com"
DEFAULT_OG = "/assets/img/og-image.jpg"
SKIP_DIRS = {"partials", "tools", "dist", ".git", ".github", "node_modules"}


def page_path(file: Path) -> str:
    rel = file.relative_to(ROOT).as_posix()
    if rel == "index.html":
        return "/"
    if rel.endswith("/index.html"):
        return "/" + rel[: -len("index.html")]
    return "/" + rel


def region(name: str, content: str, text: str) -> str:
    pattern = re.compile(rf"(<!-- @{name} -->)(.*?)(<!-- /@{name} -->)", re.S)
    if not pattern.search(text):
        return text
    return pattern.sub(lambda m: f"{m.group(1)}\n{content.strip()}\n{m.group(3)}", text, count=1)


def meta(text: str, name: str) -> str | None:
    m = re.search(rf'<meta\s+name="{name}"\s+content="([^"]*)"', text)
    return html.unescape(m.group(1)) if m else None


def games_logo(part: str) -> str:
    """Swap the Zefwih logo for the Zefwih Games logo (pages with <meta name="x-brand" content="games">)."""
    part = part.replace(
        'src="/assets/img/logo-light.webp" alt="Zefwih" width="640" height="216"',
        'src="/assets/img/games-logo-light.webp" alt="Zefwih Games" width="660" height="220"',
    )
    part = part.replace(
        'src="/assets/img/logo-dark.webp" alt="" aria-hidden="true" width="640" height="216"',
        'src="/assets/img/games-logo-dark.webp" alt="" aria-hidden="true" width="660" height="220"',
    )
    return part


def asset_version(rel: str) -> str:
    """Short content hash, so browsers re-fetch CSS/JS only when it changed."""
    return hashlib.sha1((ROOT / rel).read_bytes()).hexdigest()[:10]


def main() -> None:
    # Optional: `python3 tools/build.py index.html about/index.html` rewrites only those pages
    # (the sitemap is still built from every page).
    only = {(ROOT / a).resolve() for a in sys.argv[1:]}
    head_tpl = (
        (PARTIALS / "head.html").read_text(encoding="utf-8")
        .replace("{{css_v}}", asset_version("assets/css/site.css"))
        .replace("{{js_v}}", asset_version("assets/js/site.js"))
    )
    header = (PARTIALS / "header.html").read_text(encoding="utf-8")
    footer = (PARTIALS / "footer.html").read_text(encoding="utf-8")

    pages = sorted(
        p for p in ROOT.rglob("*.html")
        if not (set(p.relative_to(ROOT).parts) & SKIP_DIRS)
    )
    sitemap = []
    for file in pages:
        text = file.read_text(encoding="utf-8")
        path = page_path(file)
        title_m = re.search(r"<title>(.*?)</title>", text, re.S)
        title = html.unescape(title_m.group(1).strip()) if title_m else "Zefwih"
        desc = meta(text, "description") or ""
        og = meta(text, "x-og-image") or DEFAULT_OG
        noindex = meta(text, "robots") == "noindex"

        head = (
            head_tpl.replace("{{path}}", path)
            .replace("{{title}}", html.escape(title, quote=True))
            .replace("{{description}}", html.escape(desc, quote=True))
            .replace("{{image}}", og)
        )
        hdr, ftr = header, footer
        if meta(text, "x-brand") == "games":
            # Zefwih Games pages show the sub-brand logo in the header and footer
            hdr, ftr = games_logo(hdr), games_logo(ftr)
        new = region("head", head, text)
        new = region("header", hdr, new)
        new = region("footer", ftr, new)
        if only and file.resolve() not in only:
            pass
        elif new != text:
            file.write_text(new, encoding="utf-8")
            print(f"updated  {path}")
        else:
            print(f"ok       {path}")
        if not noindex and file.name != "404.html":
            sitemap.append(path)

    today = date.today().isoformat()
    urls = "\n".join(
        f"  <url><loc>{SITE_URL}{p}</loc><lastmod>{today}</lastmod></url>" for p in sitemap
    )
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{urls}\n</urlset>\n",
        encoding="utf-8",
    )
    print(f"sitemap  {len(sitemap)} urls")


if __name__ == "__main__":
    main()
