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

For search engines, the build also adds to every page: a robots hint that
allows large image previews (unless the page sets noindex), the share image's
size, and structured data (JSON-LD): the WebSite on the home page and a
BreadcrumbList everywhere else, named after the part of each <title> before
" – " or " | ". Page-specific JSON-LD (Organization, VideoGame, Service, ...)
lives in the page itself, after the head region. sitemap.xml dates a page by
the last change to its own content (tools/lastmod.json keeps a hash per page),
so template or asset updates don't touch every <lastmod>.

Images: every <img> with a sizes attribute gets its smaller copies (srcset) and
photos get a tiny blurred preview (--ph) that shows until the picture is there.
Both come from tools/images.json; run tools/images.py after adding an image.

CSS/JS URLs get a ?v=<content hash> so long browser caching stays safe:
re-run the build after editing assets/css/site.css or assets/js/site.js.
Files in assets/video/ that a page links with ?v= get theirs the same way, so a
new video under the same name reaches people who still have the old one stored.
"""
from __future__ import annotations

import hashlib
import html
import json
import re
import struct
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PARTIALS = ROOT / "partials"
SITE_URL = "https://zefwih.com"
DEFAULT_OG = "/assets/img/og-image.jpg"
SKIP_DIRS = {"partials", "tools", "dist", ".git", ".github", "node_modules"}
ORG_ID = SITE_URL + "/#organization"
LASTMOD = ROOT / "tools" / "lastmod.json"
IMAGES = ROOT / "tools" / "images.json"
ROBOTS = '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">'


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


def short_name(title: str) -> str:
    """"ARgus – Damage Checks Guided in AR | Zefwih" -> "ARgus"."""
    return re.split(r" [–|] ", title)[0].strip()


def image_size(rel: str) -> tuple[int, int] | None:
    """Width and height of a JPEG or PNG share image (no imaging library needed)."""
    f = ROOT / rel.lstrip("/")
    if not f.is_file():
        return None
    data = f.read_bytes()
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return struct.unpack(">II", data[16:24])
    if data[:2] == b"\xff\xd8":
        i = 2
        while i + 9 < len(data):
            if data[i] != 0xFF:
                i += 1
                continue
            marker, length = data[i + 1], struct.unpack(">H", data[i + 2 : i + 4])[0]
            if marker in (0xC0, 0xC1, 0xC2):
                h, w = struct.unpack(">HH", data[i + 5 : i + 9])
                return w, h
            i += 2 + length
    return None


def json_ld(path: str, title: str, titles: dict[str, str]) -> str:
    """WebSite on the home page, a BreadcrumbList on every other page."""
    if path == "/":
        data = {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "@id": SITE_URL + "/#website",
            "name": "Zefwih",
            "url": SITE_URL + "/",
            "inLanguage": "en",
            "publisher": {"@id": ORG_ID},
        }
    else:
        crumbs = [("Zefwih", "/")]
        parts = path.strip("/").split("/")
        for k in range(1, len(parts)):
            parent = "/" + "/".join(parts[:k]) + "/"
            if parent in titles:
                crumbs.append((short_name(titles[parent]), parent))
        crumbs.append((short_name(title), path))
        data = {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {"@type": "ListItem", "position": n, "name": name, "item": SITE_URL + url}
                for n, (name, url) in enumerate(crumbs, 1)
            ],
        }
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False) + "</script>"


def plain_image(tag: str) -> str:
    """An <img> tag without the loading helpers that fast_image adds."""
    tag = re.sub(r' srcset="[^"]*"', "", tag)
    tag = re.sub(r"--ph:url\([^)]*\);?|--ph-at:[^;\"]*;?", "", tag)
    return tag.replace(' style=""', "")


def fast_image(tag: str, images: dict[str, dict]) -> str:
    """Add the smaller copies and the blurred preview listed in tools/images.json."""
    tag = plain_image(tag)
    src = re.search(r'\ssrc="([^"?]+)', tag)
    info = images.get(src[1]) if src and " sizes=" in tag else None
    if not info:
        return tag
    if info["copies"]:
        stem = Path(src[1]).stem
        copies = [f"/assets/img/w/{stem}-{w}.webp {w}w" for w in info["copies"]] + [f"{src[1]} {info['w']}w"]
        tag = tag.replace(" sizes=", f' srcset="{", ".join(copies)}" sizes=', 1)
    # a picture that leaves part of its box free would show the edge of its preview there
    if "preview" in info and "object-fit:contain" not in tag:
        ph = f"--ph:url({info['preview']})"
        # the preview takes the same crop as the picture
        if at := re.search(r'object-position:\s*([^;"]+)', tag):
            ph += f";--ph-at:{at[1]}"
        if ' style="' in tag:
            tag = tag.replace(' style="', f' style="{ph};', 1)
        else:
            tag = tag[:-1] + f' style="{ph}">'
    return tag


def content_hash(text: str) -> str:
    """Hash of a page without its shared regions, so only its own content counts."""
    text = re.sub(r"<img\b[^>]*>", lambda m: re.sub(r' sizes="[^"]*"', "", plain_image(m[0])), text)
    for name in ("head", "header", "footer"):
        text = re.sub(rf"<!-- @{name} -->.*?<!-- /@{name} -->", "", text, flags=re.S)
    text = re.sub(r"\?v=[0-9a-f]+", "", text)
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:16]


def asset_version(rel: str) -> str:
    """Short content hash, so browsers re-fetch CSS/JS only when it changed."""
    return hashlib.sha1((ROOT / rel).read_bytes()).hexdigest()[:10]


def video_version(m: re.Match) -> str:
    """The same for a video or its still image: /assets/video/<name>?v=<hash>."""
    return f"{m[1]}?v={hashlib.sha256((ROOT / m[1].lstrip('/')).read_bytes()).hexdigest()[:8]}"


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
    def page_title(text: str) -> str:
        title_m = re.search(r"<title>(.*?)</title>", text, re.S)
        return html.unescape(title_m.group(1).strip()) if title_m else "Zefwih"

    titles = {page_path(f): page_title(f.read_text(encoding="utf-8")) for f in pages}
    images = json.loads(IMAGES.read_text(encoding="utf-8"))["images"]
    sitemap = []
    hashes = {}
    for file in pages:
        text = file.read_text(encoding="utf-8")
        path = page_path(file)
        title = titles[path]
        desc = meta(text, "description") or ""
        og = meta(text, "x-og-image") or DEFAULT_OG
        noindex = meta(text, "robots") == "noindex"
        size = image_size(og)
        image_meta = (
            f'<meta property="og:image:width" content="{size[0]}">\n'
            f'<meta property="og:image:height" content="{size[1]}">\n'
            if size else ""
        ) + '<meta property="og:image:alt" content="{{title}}">'

        head = (
            head_tpl.replace("{{robots}}", "" if noindex else ROBOTS)
            .replace("{{image_meta}}", image_meta)
            .replace("{{jsonld}}", "" if noindex or file.name == "404.html" else json_ld(path, title, titles))
            .replace("{{path}}", path)
            .replace("{{title}}", html.escape(title, quote=True))
            .replace("{{description}}", html.escape(desc, quote=True))
            .replace("{{image}}", og)
        )
        if re.search(r'<html lang="de"', text):
            head = head.replace('og:locale" content="en_US"', 'og:locale" content="de_DE"')
        head = "\n".join(line for line in head.splitlines() if line.strip())
        hdr, ftr = header, footer
        if meta(text, "x-brand") == "games":
            # Zefwih Games pages show the sub-brand logo in the header and footer
            hdr, ftr = games_logo(hdr), games_logo(ftr)
        new = region("head", head, text)
        new = region("header", hdr, new)
        new = region("footer", ftr, new)
        new = re.sub(r"<img\b[^>]*>", lambda m: fast_image(m[0], images), new)
        new = re.sub(r"(/assets/video/[\w.-]+)\?v=[0-9a-f]+", video_version, new)
        if only and file.resolve() not in only:
            pass
        elif new != text:
            file.write_text(new, encoding="utf-8")
            print(f"updated  {path}")
        else:
            print(f"ok       {path}")
        if not noindex and file.name != "404.html":
            sitemap.append(path)
            hashes[path] = content_hash(new)

    today = date.today().isoformat()
    known = json.loads(LASTMOD.read_text(encoding="utf-8")) if LASTMOD.exists() else {}
    lastmod = {
        p: known[p] if p in known and known[p]["hash"] == h else {"hash": h, "date": today}
        for p, h in sorted(hashes.items())
    }
    LASTMOD.write_text(json.dumps(lastmod, indent=1) + "\n", encoding="utf-8")
    urls = "\n".join(
        f"  <url><loc>{SITE_URL}{p}</loc><lastmod>{lastmod[p]['date']}</lastmod></url>" for p in sitemap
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
