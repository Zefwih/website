#!/usr/bin/env python3
"""
Prepare images so they load fast. Run it after adding or changing an image, then run build.py:

    python3 tools/images.py && python3 tools/build.py

Every <img> that has a sizes="..." attribute gets smaller copies in assets/img/w/, as many as its
sizes call for, and every photo gets a tiny blurred preview (about 200 bytes) that the page carries
itself. Both are listed in tools/images.json; build.py writes them into the pages as srcset and
--ph, so a visitor sees the preview at once and then downloads only the size the screen needs.

Illustrations drawn as SVG (name.svg) are shown as pictures (name.webp): their hundreds of shapes
made scrolling stutter, because the browser drew them again on the way. The picture is redrawn from
the SVG here whenever the SVG has changed.

Needs Pillow, and Google Chrome for the SVGs. build.py and the publishing step need neither.
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import re
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "tools" / "images.json"
OUT = ROOT / "assets" / "img" / "w"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
STEPS = (280, 480, 800, 1200)          # widths of the smaller copies
SCREENS = (360, 390, 430, 768, 1024, 1280, 1440, 1746, 1920, 2560)
# SVG illustrations shown as pictures, and the width they are drawn at (sharp on phones and high-resolution screens)
DRAWN = {
    "oeffy-key": 1200, "duplicity-key": 1600, "navistride-key": 1600, "research-assets-key": 1600,
    "fainance-key": 1600, "game-tannental": 1600, "game-carl": 1600, "game-vision": 1600,
    "fainance-app": 1500, "oeffy-tv-quiz": 1050, "oeffy-screen-morning": 660,
    "oeffy-screen-commute": 660, "oeffy-screen-world": 660, "oeffy-screen-games": 660,
}


def digest(file: Path) -> str:
    return hashlib.sha1(file.read_bytes()).hexdigest()[:10]


def shown_widths(sizes: str) -> set[float]:
    """The widths in device pixels that a sizes attribute asks for, on common screens."""
    out = set()
    for screen in SCREENS:
        for rule in sizes.split(","):
            m = re.fullmatch(r"\s*(?:\(max-width:\s*(\d+)px\)\s+)?([\d.]+)(vw|px)\s*", rule)
            if not m:
                raise SystemExit(f"cannot read sizes: {sizes!r}")
            if m[1] is None or screen <= int(m[1]):
                css = float(m[2]) * (screen / 100 if m[3] == "vw" else 1)
                out |= {css * density for density in ((2, 3) if screen < 500 else (1, 2))}
                break
    return out


def draw(name: str, width: int) -> None:
    svg = ROOT / "assets" / "img" / f"{name}.svg"
    box = re.search(r'viewBox="[\d.]+ [\d.]+ ([\d.]+) ([\d.]+)"', svg.read_text(encoding="utf-8"))
    height = round(width * float(box[2]) / float(box[1]))
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        page = Path(tmp) / "page.html"
        page.write_text(f'<body style="margin:0"><img src="{svg.as_uri()}" style="display:block;width:{width}px;height:{height}px">')
        subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--no-first-run", f"--user-data-dir={tmp}/profile",
                        "--force-device-scale-factor=1", "--default-background-color=00000000", f"--window-size={width},{height}",
                        f"--screenshot={tmp}/shot.png", page.as_uri()], check=True, capture_output=True, timeout=60)
        shot = Image.open(f"{tmp}/shot.png").convert("RGBA")
        if shot.getchannel("A").getextrema()[0] == 255:
            shot = shot.convert("RGB")
        shot.save(svg.with_suffix(".webp"), quality=80, method=6)


def preview(im: Image.Image) -> str:
    """A 32-pixel-wide copy as a data address, softened so it looks blurred and not blocky."""
    small = im.convert("RGB").resize((32, max(1, round(32 * im.height / im.width))), Image.LANCZOS)
    small = small.filter(ImageFilter.GaussianBlur(1))
    buf = io.BytesIO()
    small.save(buf, "WEBP", quality=72, method=6)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def main() -> None:
    known = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}
    drawn = known.get("drawn", {})

    def redraw(item: tuple[str, int]) -> None:
        name, width = item
        mark = f"{digest(ROOT / 'assets' / 'img' / f'{name}.svg')}-{width}"
        if drawn.get(name) != mark or not (ROOT / "assets" / "img" / f"{name}.webp").exists():
            draw(name, width)
            print(f"drawn    {name}.webp")
        drawn[name] = mark

    with ThreadPoolExecutor(4) as pool:
        list(pool.map(redraw, DRAWN.items()))

    wanted: dict[str, set[float]] = {}
    files = [p for p in ROOT.rglob("*.html") if not {"dist", ".git"} & set(p.relative_to(ROOT).parts)]
    for file in files:
        for tag in re.findall(r"<img\b[^>]*>", file.read_text(encoding="utf-8")):
            src, sizes = re.search(r'\ssrc="(/assets/[^"?]+\.webp)', tag), re.search(r'\ssizes="([^"]+)"', tag)
            if src and sizes:
                wanted.setdefault(src[1], set()).update(shown_widths(sizes[1]))

    OUT.mkdir(exist_ok=True)

    def prepare(src: str) -> tuple[str, dict]:
        file = ROOT / src.lstrip("/")
        im = Image.open(file)
        im.load()
        clear = im.mode in ("RGBA", "LA") and im.getchannel("A").getextrema()[0] < 250
        entry = {"hash": digest(file), "w": im.width, "copies": []}
        same = known.get("images", {}).get(src, {}).get("hash") == entry["hash"]
        # video stills are small already, and their address carries a ?v= that a copy would lose
        ladder = [] if src.startswith("/assets/video/") else [s for s in STEPS if s <= im.width * 0.8]
        # the copy a browser would pick for each width it may need; the original covers the rest
        for step in sorted({next((s for s in ladder if s >= w), 0) for w in wanted[src]} - {0}):
            copy = OUT / f"{file.stem}-{step}.webp"
            if not same or not copy.exists():
                small = im.convert("RGBA" if clear else "RGB").resize((step, round(im.height * step / im.width)), Image.LANCZOS)
                small.save(copy, quality=88 if clear else 78, method=6)
            if copy.stat().st_size < file.stat().st_size * 0.9:
                entry["copies"].append(step)
        if not clear:
            entry["preview"] = preview(im)
        return src, entry

    with ThreadPoolExecutor(6) as pool:
        images = dict(pool.map(prepare, sorted(wanted)))
    keep = {f"{Path(src).stem}-{step}.webp" for src, entry in images.items() for step in entry["copies"]}
    for old in OUT.glob("*.webp"):
        if old.name not in keep:
            old.unlink()
            print(f"removed  {old.name}")
    MANIFEST.write_text(json.dumps({"drawn": drawn, "images": images}, indent=1) + "\n")
    print(f"images   {len(images)} in use, {len(keep)} smaller copies")


if __name__ == "__main__":
    main()
