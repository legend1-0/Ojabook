"""Build the static site for GitHub Pages into dist/.

GitHub Pages caps files at 100 MB and doesn't serve Git LFS files, so every model file
over 45 MB is split into pieces. sw.js reads models/chunks.json and joins them again.
Usage:  python3 tools/build_pages.py        (run from the repo root, with LFS files pulled)
"""
import json, os, shutil

CHUNK = 45 * 1024 * 1024
APP = ["index.html", "app.js", "parser.js", "templates.js", "asr-worker.js", "tts-worker.js", "sw.js", "manifest.json", "README.md"]
OUT = "dist"

shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)
for f in APP:
    shutil.copy(f, OUT)
shutil.copytree("vendor", f"{OUT}/vendor")
open(f"{OUT}/.nojekyll", "w").close()  # serve files as-is

chunks = {}
for root, _, files in os.walk("models"):
    for name in files:
        src = os.path.join(root, name)
        dst_dir = os.path.join(OUT, root)
        os.makedirs(dst_dir, exist_ok=True)
        with open(src, "rb") as fh:
            head = fh.read(200)
        if head.startswith(b"version https://git-lfs"):
            raise SystemExit(f"{src} is an LFS pointer. Run `git lfs pull` first.")
        size = os.path.getsize(src)
        if size <= CHUNK:
            shutil.copy(src, dst_dir)
            continue
        parts = []
        with open(src, "rb") as fh:
            i = 0
            while block := fh.read(CHUNK):
                part = f"{src}.part{i:02d}"
                with open(os.path.join(OUT, part), "wb") as out:
                    out.write(block)
                parts.append(part.replace(os.sep, "/"))
                i += 1
        chunks[src.replace(os.sep, "/")] = {"parts": parts, "size": size}
        print(f"split {src} ({size / 1e6:.0f} MB) into {len(parts)} pieces")

with open(f"{OUT}/models/chunks.json", "w") as fh:
    json.dump(chunks, fh, indent=1)
print("built", OUT)
