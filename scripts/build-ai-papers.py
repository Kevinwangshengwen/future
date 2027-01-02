"""Build AI-readable paper guides from the same local QP and MS crops as the desk."""
import argparse
from collections import defaultdict
from contextlib import ExitStack
import json
from pathlib import Path
import re
import unicodedata

import fitz

DIST = Path(__file__).resolve().parents[1] / 'dist'
# SymbolMT fonts in some papers have embedded glyph names but no ToUnicode map.
# Only translate known names. Never infer an operator from its neighbours.
SYMBOL = {'g11': '(', 'g12': ')', 'g14': '+', 'g16': '−', 'g32': '=', 'g83': 'π',
          'g84': 'θ', 'g122': '≠', 'g123': '≡', 'g124': '≈', 'g179': '∫',
          'g167': '', 'g183': '', 'g168': '⎜', 'g169': '', 'g184': '⎟', 'g185': ''}
SPECIAL = {'\uf8eb': '(', '\uf8ec': '', '\uf8ed': '', '\uf8f6': ')', '\uf8f7': '', '\uf8f8': ''}
MISSING = '【缺失】未取得可靠文字，请直接打开对应 PDF 核实。'


def symbol_names(page):
    maps = []
    for xref, ext, _, name, *_ in page.get_fonts():
        if ext != 'cff' or not name.endswith('+SymbolMT'):
            continue
        try:
            font = fitz.Font(fontbuffer=page.parent.extract_font(xref)[-1])
            maps.append([SYMBOL.get(fitz.mupdf.fz_get_glyph_name2(font.this, i), '□')
                         for i in range(font.glyph_count)])
        except (RuntimeError, ValueError, AttributeError):
            return []
    return maps[0] if maps and all(v == maps[0] for v in maps) else []


def clean(text):
    return ' '.join(re.sub(r'_{4,}|\.{12,}', ' ', text).split()).strip()


def lines(glyphs):
    """Order separated font runs by baseline, preserving obvious exponents."""
    rows = []
    for x, right, y, size, text in sorted(glyphs, key=lambda g: g[2]):
        if not rows or y - rows[-1][0] > 2.6:
            rows.append((y, []))
        rows[-1][1].append((x, right, size, text))
    # Pearson prints small powers about half a body height above the baseline.
    for y, run in rows:
        if not run or max(c[2] for c in run) > 9.5:
            continue
        for baseline, row in rows:
            if not 2.4 < abs(baseline-y) < 7.5 or not row:
                continue
            if not any(s > 1.2*run[0][2] and abs(right-min(c[0] for c in run)) < 2
                       for x, right, s, _ in row):
                continue
            prefix = '^' if baseline > y else '_'
            chunks = []
            for glyph in sorted(run):
                if not chunks or glyph[0] - chunks[-1][-1][1] > 2:
                    chunks.append([])
                chunks[-1].append(glyph)
            for chunk in chunks:
                text = ''.join(g[-1] for g in chunk)
                row.append((chunk[0][0], chunk[-1][1], chunk[0][2],
                            prefix + (text if len(text)==1 else '{' + text + '}')))
            run.clear()
            break
    output = []
    for _, row in rows:
        prev, result = -100, ''
        for x, right, size, text in sorted(row):
            if x - prev > 0.15*size:
                result += ' '
            result += text
            prev = right
        result = clean(result)
        if result and result != '.' and 'DO NOT WRITE IN THIS AREA' not in result:
            output.append(result)
    return output


def math_layout(page, clip, chars):
    # Treat only isolated short horizontal lines with centred text on both
    # sides as fraction bars. Thin rules on the exam's answer grid are longer.
    bars = []
    for path in page.get_drawings():
        if not path['rect'].intersects(clip) and not clip.contains(path['rect']):
            continue
        segments = [i for i in path['items'] if i[0]=='l']
        if len(segments)>=4:
            a, b, c, d = segments[:4]
            if (a[1].x < b[1].x < c[1].x < d[1].x < d[2].x
                    and 0 < a[1].y-b[1].y < 3 and 1 < c[1].y-b[1].y < 8
                    and c[1].y-d[1].y > 8 and abs(d[1].y-d[2].y)<.1):
                # A square root can be drawn as a vector, with no text glyph.
                chars.extend([(a[1].x, d[1].x, c[1].y, 12, '√('),
                              (d[2].x, d[2].x, c[1].y, 12, ')')])
                continue
        for _, left, right in segments:
            if abs(left.y-right.y)<.2 and 4 < right.x-left.x < 215 and clip.contains(left):
                bars.append((left.x, right.x, left.y))
    for left, right, y in bars:
        nearby = [c for c in chars if left-.4 < (c[0]+c[1])/2 < right+.4]
        upper = [c for c in nearby if -16 < c[2]-y < -.6]
        lower = [c for c in nearby if 2.4 < c[2]-y < 16]
        if not upper or not lower or min(c[2] for c in lower)-y < 3:
            continue
        if any(abs(min(c[0] for c in g)+max(c[1] for c in g)-left-right)>5
               for g in [upper,lower]):
            continue
        top, bottom = lines(upper), lines(lower)
        if len(top)==len(bottom)==1 and max(c[2] for c in lower)-y>7:
            used = set(upper + lower)
            chars[:] = [c for c in chars if c not in used]
            chars.append((left,right,y+3,12,f'({top[0]})/({bottom[0]})'))


def extract(page, clip):
    chars = []
    symbols = None
    for span in page.get_texttrace():
        x0, y0, x1, y1 = span['bbox']
        if (span['dir'][0] < .95 or span['type'] == 3 or 'Barcode' in span['font']
                or x1 < clip.x0 or x0 > clip.x1 or y1 < clip.y0 or y0 > clip.y1):
            continue
        for code, gid, (x, y), rect in span['chars']:
            if not (clip.x0 <= (x+rect[2])/2 <= clip.x1 and clip.y0 <= (rect[1]+rect[3])/2 <= clip.y1):
                continue
            text = chr(code) if 0 < code <= 0x10ffff else '□'
            if text.isspace() or text == '_':
                continue
            if text == '�' and span['font'] == 'SymbolMT':
                if symbols is None:
                    symbols = symbol_names(page)
                text = symbols[gid] if 0 <= gid < len(symbols) else '□'
                if text in ('⎜','⎟') or (text in ('(', ')') and span['size'] > 15):
                    text = text.replace('⎜','(').replace('⎟',')')
                    y -= 3
            if text == '\uf085' and span['font'] == 'EuclidMathTwo':
                text = '≥'
            if text in SPECIAL:
                text = SPECIAL[text]
            elif text and (text == '�' or unicodedata.category(text).startswith('C')):
                text = '□'
            if text:
                chars.append((x, rect[2], y, span['size'], text))
    for integral in [c for c in chars if c[4]=='∫' and c[3]>20]:
        x, right, y, size, _ = integral
        limits = [c for c in chars if c[3]<10 and right-1 < c[0] < right+11]
        lower = sorted(c for c in limits if 0 < c[2]-y < 6)
        upper = sorted(c for c in limits if size*.65 < y-c[2] < size)
        if lower and upper:
            chars = [c for c in chars if c not in lower+upper+[integral]]
            bounds = [''.join(c[-1] for c in row) for row in [lower, upper]]
            chars.append((x, right, y-.3*size, 12, '∫_{%s}^{%s}' % tuple(bounds)))
    math_layout(page, clip, chars)
    return '\n'.join(lines(chars))


def excerpts(doc, parts, limit):
    pages, fragments = [], []
    missing = not parts or doc is None
    for page_no, coords, normalized in parts:
        if page_no not in pages:
            pages.append(page_no)
        if doc is None or not 1 <= page_no <= len(doc):
            missing = True
            continue
        try:
            page = doc[page_no-1]
            if normalized:
                x, y, w, h = coords
                coords = [x*page.rect.width, y*page.rect.height,
                          (x+w)*page.rect.width, (y+h)*page.rect.height]
            area = fitz.Rect(coords) * page.derotation_matrix
            text = extract(page, area)
            if text:
                fragments.append(text)
        # MuPDF errors include version-specific exception classes. A single
        # unreadable crop must not remove the other guides from the release.
        except Exception as exc:
            print('Text unavailable:', doc.name, page_no, exc)
            missing = True
    result = '\n'.join(fragments)
    if len(result) > limit:
        result = result[:limit].rsplit('\n', 1)[0] + '\n【节选】余下内容请查原件。'
    if missing or not re.search('[a-zA-Z]{2,}|[MAB][1-9]', result):
        result = (result + '\n' + MISSING).strip()
    return (' · PDF 第 ' + '、'.join(map(str, pages)) + ' 页' if pages else '') + '\n' + result


def read(path, fallback=None):
    if not path.exists() and fallback is not None:
        return fallback
    return json.loads(path.read_text(encoding='utf8'))


def catalogues(root):
    data = root/'data'
    bank = read(data/'past-bank.json')
    layout = read(data/'past-layout.json', {}).get('questions', {})
    sources = {}
    ids = {}
    cuts = defaultdict(dict)
    for row in bank['papers']:
        key = f"{row['stage']}-{row['year']}-{row['month']}-{row['variant'] or 'base'}"
        ids[row['id']] = key
        sources[key] = (row['pdf'], row['markScheme'])
    for row in bank['questions']:
        key = ids[row['paper']]
        qp = [(p['page'], p['crop'], True) for p in layout.get(row['id'], row['pages']) if p.get('crop')]
        ms = [(p['page'], p['crop'], True) for piece in row['markSchemePages']
              for p in piece['originalRefs'] if p['pdf'] == sources[key][1]]
        cuts[key][row['number']] = (qp, ms)
    for key, row in read(data/'extra-downloads.json', {}).items():
        sources.setdefault(key, (row.get('downloadQp'), row.get('downloadMs')))
    for unit in ('P1', 'P2', 'P3', 'P4', 'S1', 'M1'):
        for key, questions in read(data/f'extra-practice-{unit}.json', {}).items():
            for row in questions:
                qp = [(n, box, True) for n, box in row.get('parts', [])]
                ms = [(n, box, False) for n, box in row.get('msParts', [])]
                cuts[key][row['n']] = (qp, ms)
    return sources, cuts


def paper(root, key, marks, topics, sources, cuts):
    parts = [f'Pure Practice · Edexcel IAL · {key}',
             '原始满分 75 分。各题满分依次为 ' + '、'.join(map(str, marks)) + '。',
             '以下为原卷与评分表文字摘录，仅供定位题意与复盘。图形、公式、分式、上下标和表格可能缺失或错位，□ 表示未识别的符号。'
             '不确定时核对原 PDF，无法查看请明说。不要据此猜测学生的作答、扣分或错因。']
    with ExitStack() as stack:
        docs = []
        for name, path in zip(('原卷', '评分表'), sources):
            doc = None
            if path and path.startswith('assets/') and (root/path).is_file():
                try:
                    doc = stack.enter_context(fitz.open(root/path))
                    parts.append(f'{name} https://wk2026.cn/{path}')
                except Exception as exc:
                    print('PDF unavailable:', key, exc)
            docs.append(doc)
        for n, maximum in enumerate(marks, 1):
            qp, ms = cuts.get(n, ([], []))
            topic = '、'.join(topics[n-1][1:]) if n <= len(topics) else ''
            heading = f'## Q{n} · {maximum} 分' + (' · ' + topic if topic else '')
            parts.extend(['', heading, '题面' + excerpts(docs[0], qp, 2600),
                          '评分表' + excerpts(docs[1], ms, 900)])
    return '\n'.join(parts)+'\n'


def build_directory(papers, dest):
    # Ordinary links are readable by clients that cannot execute the app.
    pages = ['''<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>数学试卷文字目录 · Pure Practice</title>
<style>
:root{color-scheme:light dark;font:16px/1.65 system-ui,sans-serif}
body{max-width:820px;padding:18px 5vw 60px;margin:auto}
nav,section{display:flex;gap:8px;flex-wrap:wrap}h1{font-size:25px}h2{font-size:20px}
a{color:inherit;text-decoration-color:#8e9eb5;text-underline-offset:4px}
section a,nav a{border:1px solid #919baa55;border-radius:11px;padding:9px 13px;text-decoration:none}
section a:hover,nav a:hover{background:#919baa22}section a{flex:1 0 208px}
</style><body>
<a href="ai.html">‹ 复盘说明</a>
<h1>数学试卷文字目录</h1><p>选择试卷查看题面、每题满分和对应的评分表文字。遇到图形、复杂公式或缺失的符号，请核对原卷。</p>
<nav><a href="analysis.html#ai">选卷发给 AI</a><a href="analysis.html#ai-template">自己填复盘</a>''']
    units = ['P1','P2','P3','P4','M1','S1']
    pages.extend(f'<a href="#{unit}">{unit}</a>' for unit in units)
    pages.append('</nav>')
    for unit in units:
        pages.append(f'<h2 id="{unit}">{unit}</h2><section>')
        for key in sorted((k for k in papers if k.startswith(unit+'-')),
                          key=lambda k: tuple(map(int,k.split('-')[1:3])), reverse=True):
            _, year, month, region = key.split('-')
            variant = {'A':'中国区 A 卷', 'R':'R 卷', 'base':'国际卷'}[region]
            pages.append(f'<a href="ai-papers/{key}.txt">{unit} · {year} 年 {month} 月 · {variant}</a>')
        pages.append('</section>')
    pages.append('</body></html>')
    dest.write_text('\n'.join(pages)+'\n', encoding='utf8')


def build(root, out):
    sources, cuts = catalogues(root)
    topics = read(root/'data/exam-analysis.json')
    papers = read(root/'ai-papers.json')['papers']
    out.mkdir(parents=True, exist_ok=True)
    incomplete = []
    count = 0
    for key, marks in papers.items():
        if (not re.fullmatch(r'(?:P[1-4]|S1|M1)-\d{4}-(?:1|6|10)-(?:base|A|R)', key)
                or sum(marks) != 75 or marks != [row[0] for row in topics[key]]):
            raise ValueError(f'Inconsistent paper ID or maxima: {key}')
        text = paper(root, key, marks, topics[key], sources.get(key, (None, None)), cuts[key])
        if MISSING in text:
            incomplete.append(key)
        (out/(key+'.txt')).write_text(text, encoding='utf8')
        count += len(marks)
    build_directory(papers, out.parent/'ai-papers.html')
    print('AI paper guides:', len(papers), 'papers,', count, 'questions,', len(incomplete),
          'papers with missing excerpts:', ', '.join(incomplete))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path, default=DIST)
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    build(args.root, args.output or args.root/'ai-papers')
