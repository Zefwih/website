#!/usr/bin/env python3
"""
Build the site and put exactly what goes online into dist/.

GitHub Actions runs this on every push and publishes dist/ to GitHub Pages
(.github/workflows/pages.yml). Everything listed in tools/deploy-exclude.txt
stays out: partials, tools, the README and the git files never go online.

GitHub Pages ignores .htaccess, so the old WordPress links from _redirects also
get small forwarding pages (an instant redirect plus a canonical link, which
search engines treat like a permanent move). On Apache hosting the .htaccess
redirects answer first and these pages are never reached.

    python3 tools/dist.py
"""
from __future__ import annotations

import html
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
sys.path.insert(0, str(ROOT / "tools"))
from build import SITE_URL  # noqa: E402

FORWARD = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>This page has moved – Zefwih</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="{url}">
<meta http-equiv="refresh" content="0; url={to}">
<script>location.replace({to_js} + location.search + location.hash);</script>
</head>
<body>
<p>This page has moved to <a href="{to}">{url}</a>.</p>
</body>
</html>
"""


def exclude_rules() -> tuple[set[str], set[str]]:
    """Top-level names to skip ("/name" lines) and names to skip anywhere (other lines)."""
    top, anywhere = {"dist"}, set()
    for line in (ROOT / "tools" / "deploy-exclude.txt").read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        (top if line.startswith("/") else anywhere).add(line.strip("/"))
    return top, anywhere


def copy_site() -> None:
    top, anywhere = exclude_rules()
    if DIST.exists():
        shutil.rmtree(DIST)
    DIST.mkdir()
    ignore = shutil.ignore_patterns(*anywhere) if anywhere else None
    for entry in sorted(ROOT.iterdir()):
        if entry.name in top or entry.name in anywhere:
            continue
        if entry.is_dir():
            shutil.copytree(entry, DIST / entry.name, ignore=ignore)
        else:
            shutil.copy2(entry, DIST / entry.name)


def write_forwards() -> int:
    """One forwarding page per old path in _redirects ("/old  /new  301"; "/old/*" forwards /old/)."""
    written = 0
    for line in (ROOT / "_redirects").read_text().splitlines():
        parts = line.split()
        if len(parts) < 2 or parts[0].startswith("#"):
            continue
        src, to = parts[0], parts[1]
        folder = src[:-2] if src.endswith("/*") else src
        folder = folder.strip("/")
        page = DIST / folder / "index.html"
        if not folder or page.exists():
            continue  # never replace a real page
        page.parent.mkdir(parents=True, exist_ok=True)
        page.write_text(FORWARD.format(
            url=html.escape(SITE_URL + to), to=html.escape(to), to_js=json.dumps(to)))
        written += 1
    return written


def main() -> None:
    subprocess.run([sys.executable, str(ROOT / "tools" / "build.py")], check=True)
    copy_site()
    forwards = write_forwards()
    files = [p for p in DIST.rglob("*") if p.is_file()]
    size = sum(p.stat().st_size for p in files) / 1048576
    print(f"dist     {len(files)} files ({forwards} forwarding pages for old links), {size:.1f} MB")


if __name__ == "__main__":
    main()
