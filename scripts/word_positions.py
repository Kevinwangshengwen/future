"""Index paper words when generating the exact preview, never during scrolling."""
from collections import defaultdict
from pathlib import Path
import gzip
import json
import re
import shutil
import subprocess
import time

import fitz

def _record(text, x, y, width, height, size):
    w,h = size
    if not (0 <= x+width/2 <= w and 0 <= y+height/2 <= h):
        return None
    x1,y1 = min(w,x+width),min(h,y+height)
    x,y = max(0,x),max(0,y)
    if x1<=x or y1<=y or not text or len(text)>80:
        return None
    return [text,round(x*10000/w),round(y*10000/h),
            max(1,round((x1-x)*10000/w)),max(1,round((y1-y)*10000/h))]

def index_crop(path, page, rect, scale, size, offset=0):
    """Use rotated, clipped coordinates, with the same padding and trim as the WebP."""
    area=(rect & page.rect)*fitz.Matrix(scale,scale)
    left,top=area.irect.x0,area.irect.y0+offset
    rotation=page.rotation_matrix
    words=[]
    try:
        for word in page.get_text('words',clip=rect*page.derotation_matrix,sort=True):
            box=fitz.Rect(word[:4])*rotation
            row=_record(word[4],box.x0*scale-left,box.y0*scale-top,box.width*scale,box.height*scale,size)
            if row: words.append(row)
        # Mark bitmap-only crops, so the build can OCR those within a fixed budget.
        if not any(re.search('[a-zA-Z]{2}',r[0]) for r in words):
            if any((fitz.Rect(info['bbox'])*rotation & rect).get_area()>rect.get_area()*.3
                   for info in page.get_image_info()):
                Path(str(path)+'.scan').touch()
    except (RuntimeError,ValueError,OverflowError) as err:
        print('No PDF text for',path.name,err)
    if words:
        Path(str(path)+'.words').write_text(json.dumps(words,ensure_ascii=False,separators=(',',':')),encoding='utf8')

def scan(path):
    from PIL import Image
    with Image.open(path) as image:
        size=image.size
    result=subprocess.run(['tesseract',str(path),'stdout','-l','eng','tsv'],
        capture_output=True,timeout=6,check=True)
    words=[]
    for line in result.stdout.decode('utf8','replace').splitlines()[1:]:
        cells=line.split('\t')
        if len(cells)!=12 or cells[0]!='5' or float(cells[-2]) < 45: continue
        row=_record(cells[-1],*map(int,cells[6:10]),size)
        if row: words.append(row)
    if words:
        Path(str(path)+'.words').write_text(json.dumps(words,ensure_ascii=False,separators=(',',':')),encoding='utf8')
        return 1
    return 0

def bucket(name):
    value=0
    for char in name: value=(value*31+ord(char))%256
    return value

def bundle(root):
    by_id=defaultdict(list)
    deadline=time.monotonic()+120
    pending=restored=0
    engine=shutil.which('tesseract')
    for folder in ('extra-practice','practice-previews'):
        base=root/'assets'/folder
        for marker in sorted(base.glob('*.scan')):
            pending+=1
            if engine and time.monotonic()<deadline:
                try: restored+=scan(marker.with_suffix(''))
                except (OSError,ValueError,subprocess.SubprocessError): pass
            marker.unlink()
        for entry in base.glob('*.words'):
            name=entry.name[:-6]
            by_id[bucket(name)].append((name,entry))
    total=images=0
    (root/'data').mkdir(parents=True,exist_ok=True)
    for ident,entries in sorted(by_id.items()):
        data={name:json.loads(path.read_bytes()) for name,path in sorted(entries)}
        payload=gzip.compress(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode(),compresslevel=5,mtime=0)
        (root/'data'/f'words-{ident:02x}.json.gz').write_bytes(payload)
        total+=len(payload)
        images+=len(data)
        for _,path in entries:path.unlink()
    print('Word positions:',images,'images,',total,'compressed bytes, OCR:',restored,'of',pending,'bitmap candidates')
