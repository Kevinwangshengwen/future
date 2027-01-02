"""Rasterise just the opening sheet of each local print edition at publish time."""
from concurrent.futures import ProcessPoolExecutor
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
import json

import fitz
from PIL import Image
from word_positions import index_crop


def first_sheet(job):
    dist, key, rel = job
    if not re.fullmatch(r'assets/(?:extra-papers/[A-Za-z0-9_-]+|p[123])\.pdf', rel):
        return key, None
    path = dist / rel
    try:
        with fitz.open(path) as doc:
            page = doc[0]
            # Keep colours (including shaded diagrams). Cap extreme page ratios.
            scale = min(1120 / page.rect.width, 1440 / page.rect.height)
            pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
            image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        out = BytesIO()
        image.save(out, 'WEBP', quality=80, method=2)
        data = out.getvalue()
        # Large photos should never compete with the actual document download.
        if len(data) > 86_000:
            image.thumbnail((820, 1100), Image.Resampling.LANCZOS)
            out = BytesIO()
            image.save(out, 'WEBP', quality=72, method=3)
            data = out.getvalue()
            if len(data) > 100_000:
                return key, None
        name = "sheet-" + sha256(data).hexdigest()[:20]
        (dist / 'assets/practice-previews' / (name + '.webp')).write_bytes(data)
        with fitz.open(path) as doc:
            page=doc[0]
            index_crop(dist/'assets/practice-previews'/(name+'.webp'),page,page.rect,image.width/page.rect.width,image.size)
        return key, name
    except (OSError, RuntimeError, ValueError, IndexError) as error:
        print('Skipping optional opening sheet', rel, error)
        return key, None


def prepare_reader_previews(dist: Path, downloads, workers):
    (dist / 'assets/practice-previews').mkdir(parents=True, exist_ok=True)
    jobs = [(dist, key, row['printPdf']) for key, row in downloads.items() if row.get('printPdf')]
    for _, key, rel in jobs:
        if re.fullmatch(r'assets/extra-papers/[A-Za-z0-9_-]+[.]pdf', rel):
            pdf = dist / rel
            if pdf.is_file() and 0 < pdf.stat().st_size <= 2_097_152:
                downloads[key]['smallPrint'] = True
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for key, name in pool.map(first_sheet, jobs, chunksize=4):
            if name:
                downloads[key]['firstSheet'] = name
    covers = {}
    for unit in ('P1', 'P2', 'P3'):
        rel = 'assets/' + unit.lower() + '.pdf'
        if (dist / rel).is_file():
            _, name = first_sheet((dist, unit, rel))
            if name:
                covers[unit] = name
    (dist / 'data/book-covers.json').write_text(json.dumps(covers))
    print('Prepared opening sheets for', sum('firstSheet' in r for r in downloads.values()), 'print editions')
