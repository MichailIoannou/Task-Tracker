#!/usr/bin/env python3
"""Keep the images Mike pastes into the Markdown files of "Project Overview/" in one folder.

  scripts/images.py [--dry-run]   one sweep by hand (--dry-run: say what would happen, change nothing)

scripts/run-loop.py runs `sweep` while a loop lasts. WebStorm saves a pasted image next to the file as img.png,
img_1.png, … and reuses a name as soon as it is free, so every image that a Markdown file links to is moved to
"Project Overview/Images/" under a name that cannot come back (img-<month day>-<time of the paste>.png) and every
link to it is rewritten, in every Markdown file of the folder. An image no Markdown file links to any more is
deleted once it is UNLINKED_AGE old. A file in Images/ that a Markdown file only names (`img-1011-121947.png`
without the link around it, as an agent may write when it rewords a note) counts as linked and is kept.

Nothing is ever lost half-way: the image is copied first, then the links are rewritten file by file (each one
only if it still reads as it did when it was scanned), and the old image is removed last and only when every link
was rewritten. An image or a Markdown file saved within the last QUIET seconds is left for the next sweep, so a
file Mike or an agent is writing is not touched.
"""
import os
import re
import shutil
import sys
import time
from datetime import datetime
from pathlib import Path
from urllib.parse import unquote

from loop import DIR, retried

IMAGES = "Images"
SUFFIXES = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg"}
# seconds an image and the files linking to it must be unchanged before they are touched. Well above WebStorm's
# autosave (15 s after the last keystroke): only the saved file can be seen from here, and rewriting it under a
# buffer Mike is still typing in makes the editor and the disk disagree
QUIET = 60
UNLINKED_AGE = 600  # seconds after which an image nothing links to is deleted: the link of a fresh paste may not be saved yet
# ![alt](target) or ![alt](target "title"), and <img … src="target">; the target may be written <like this>
LINK = re.compile(r'!\[(?P<alt>[^\]]*)\]\((?P<target><[^>\n]+>|[^)\s]+)(?P<title>\s+"[^"\n]*")?\)'
                  r'|<img\b[^>]*?\bsrc="(?P<src>[^"\n]+)"')
NAMED = re.compile(r"\bimg-\d{4}-\d{6}(?:-\d+)?\.\w+")  # a name given by new_name(), wherever it stands in a text


def images():
    return [p for p in DIR.rglob("*") if p.is_file() and p.suffix.lower() in SUFFIXES]


def linked(md, target):
    """The image file a link in `md` means, or None: looked up from the file's own folder, then from
    "Project Overview/" (entries travel between files, e.g. into Archive/, and take their links along unchanged)."""
    target = unquote(target.strip("<>"))
    if re.match(r"[a-z][a-z0-9+.-]*:|/|#", target, re.I):
        return None
    for base in (md.parent, DIR):
        path = Path(os.path.normpath(base / target))
        if path.suffix.lower() in SUFFIXES and path.is_file() and DIR in path.parents:
            return path
    return None


def scan():
    """({image: [(markdown file, its text)]}, every image) as the folder is now."""
    links = {}
    for md in DIR.rglob("*.md"):
        try:
            text = md.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue
        for m in LINK.finditer(text):
            image = linked(md, m["target"] or m["src"])
            if image and (md, text) not in links.setdefault(image, []):
                links[image].append((md, text))
        for name in set(NAMED.findall(text)):
            image = DIR / IMAGES / name
            if image.is_file() and (md, text) not in links.setdefault(image, []):
                links[image].append((md, text))
    return links, images()


def rewritten(md, text, image, new):
    """`text` with every link to `image` pointing at `new` (an alt text that was the old file name follows)."""
    target = Path(os.path.relpath(new, md.parent)).as_posix()

    def swap(m):
        old = m["target"] or m["src"]
        if linked(md, old) != image:
            return m[0]
        if m["src"]:
            return m[0][: m.start("src") - m.start()] + target + m[0][m.end("src") - m.start():]
        alt = new.name if m["alt"] == image.name else m["alt"]
        return f"![{alt}]({target}{m['title'] or ''})"

    return LINK.sub(swap, text)


def new_name(image):
    stamp = datetime.fromtimestamp(image.stat().st_mtime)
    for n in range(1, 1000):
        path = DIR / IMAGES / f"img-{stamp:%m%d-%H%M%S}{f'-{n}' if n > 1 else ''}{image.suffix.lower()}"
        if not path.exists() or path.read_bytes() == image.read_bytes():  # a copy left by a move that stopped: reuse
            return path
    raise OSError(f"no free name for {image.name}")


def quiet_for(path, now, age):
    try:
        return now - path.stat().st_mtime >= age
    except OSError:  # gone meanwhile
        return False


def quiet(path, now):
    return quiet_for(path, now, QUIET)


def move(image, files, dry):
    """Copy, rewrite every link, remove the old file; the line for the log, or None when a file changed meanwhile
    (the old image and the links not yet rewritten stay valid; the next sweep finishes the job)."""
    new = new_name(image)
    where = f"{image.relative_to(DIR)} -> {new.relative_to(DIR)}, {len(files)} file(s) updated"
    if dry:
        return f"would move {where}"
    new.parent.mkdir(exist_ok=True)
    if not new.exists():
        shutil.copy2(image, new)
    for md, text in files:
        if md.read_text(encoding="utf-8") != text:
            return None
        tmp = md.with_name(md.name + ".tmp")
        tmp.write_text(rewritten(md, text, image, new), encoding="utf-8")
        retried(lambda: os.replace(tmp, md))
    image.unlink()
    return f"image {where}"


def sweep(dry=False):
    """One pass over the folder; the lines to log."""
    out, skipped, ours = [], set(), set()  # ours: the files this sweep wrote itself
    while True:  # one image at a time: each move changes the texts the next one is judged by
        links, found = scan()
        now = time.time()
        todo = [i for i in found if i in links and i.parent != DIR / IMAGES and i not in skipped
                and quiet(i, now) and all(md in ours or quiet(md, now) for md, _ in links[i])]
        if not todo:
            break
        image = sorted(todo)[0]
        line = move(image, links[image], dry)
        skipped.add(image)
        ours.update(md for md, _ in links[image])
        if line:
            out.append(line)
    for image in sorted(found):
        if image not in links and quiet_for(image, now, UNLINKED_AGE):
            out.append(f"{'would delete' if dry else 'deleted'} {image.relative_to(DIR)}: no Markdown file links to it")
            if not dry:
                image.unlink()
    return out


if __name__ == "__main__":
    print("\n".join(sweep("--dry-run" in sys.argv[1:])) or "images: nothing to do")
