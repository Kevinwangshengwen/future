"""Offline checks for the maths paper guides. Never edits the published site."""
from pathlib import Path
import json
import runpy
import tempfile
import re

import fitz

api = runpy.run_path(str(Path(__file__).with_name('build-ai-papers.py')))
root = api['DIST']
keys = api['read'](root/'ai-papers.json')['papers']
topics = api['read'](root/'data/exam-analysis.json')
sources, cuts = api['catalogues'](root)
for key, marks in keys.items():
    assert marks == [row[0] for row in topics[key]] and sum(marks) == 75, key

# A real historical paper, with source rectangles for both the question and
# the answer. Use the source pages rather than page numbers in the print copy.
key = 'P2-2025-1-base'
guide = api['paper'](root, key, keys[key], topics[key], sources[key], cuts[key])
assert guide.startswith('Pure Practice · Edexcel IAL · P2-2025-1-base\n')
assert guide.count('## Q') == len(keys[key])
assert '## Q1 · 4 分 · ' in guide
assert '题面 · PDF 第 2 页' in guide and '评分表 · PDF 第 4 页' in guide
assert 'https://wk2026.cn/assets/past-papers/p2-jan-2025-ms.pdf' in guide
assert 'arithmetic series' in guide and '85 A1' in guide
assert '2.05^8' in guide and 'S = 2 + 5 + 8 + 11' in guide
assert '【缺失】' not in guide and not re.search(r'[\x00-\x09\x0b-\x1f]', guide)

# Simulate an additional paper with two questions sharing both PDF pages.
# QP uses fractional x,y,width,height and MS uses absolute x0,y0,x1,y1.
with tempfile.TemporaryDirectory() as temp:
    base = Path(temp)
    (base/'assets').mkdir()
    (base/'data').mkdir()
    def save(path, data):
        (base/(path+'.json')).write_text(json.dumps(data), encoding='utf8')

    test_id = 'P4-2026-6-A'
    save('ai-papers', {'papers': {test_id: [30,45]}})
    save('data/exam-analysis', {test_id: [[30,'A'],[45,'B']]})
    save('data/past-bank', {'papers': [],'questions': []})
    save('data/extra-downloads', {test_id: {'downloadQp':'assets/qp.pdf','downloadMs':'assets/ms.pdf'}})
    save('data/extra-practice-P4', {test_id:[
        {'n':1,'parts':[[1,[0,0,1,.5]]],'msParts':[[1,[0,0,300,100]]]},
        {'n':2,'parts':[[1,[0,.5,1,.5]]],'msParts':[[1,[0,100,300,200]]]}]})
    for kind in ('qp','ms'):
        with fitz.open() as doc:
            page = doc.new_page(width=300, height=200)
            page.insert_text((15,50), 'First '+kind)
            page.insert_text((15,150), 'Second '+kind)
            doc.save(base/'assets'/(kind+'.pdf'))
    api['build'](base,base/'ai-papers')
    def text():
        return (base/'ai-papers'/(test_id+'.txt')).read_text(encoding='utf8')

    _, first, second = text().split('## Q')
    assert 'First qp' in first and 'First ms' in first and 'Second' not in first
    assert 'Second qp' in second and 'Second ms' in second and 'First' not in second
    assert '【缺失】' not in text()
    (base/'assets/ms.pdf').unlink()
    api['build'](base,base/'ai-papers')
    assert text().count('【缺失】') == 2 and 'First qp' in text()
    assert 'assets/ms.pdf' not in text()

print('PASS real Edexcel paper, question headers, marks, shared PDF crops and missing source handling')
