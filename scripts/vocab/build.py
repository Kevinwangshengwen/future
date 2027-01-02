"""python3 build.py /path/to/ecdict-0.0.4.tgz /path/to/dist/vocab
Requires Python 3.10+. Obtain upstream with npm pack ecdict@0.0.4 --ignore-scripts
Keep dict.js and LICENSE.txt beside ranges.json. No package hooks required.
"""
import base64,collections,csv,gzip,hashlib,io,json,pathlib,re,sys,tarfile
src=pathlib.Path(sys.argv[1])
dest=pathlib.Path(sys.argv[2])
dest.mkdir(exist_ok=True,parents=True)
if base64.b64encode(hashlib.sha512(src.read_bytes()).digest()).decode()!='nFlK3dCARkW9/RbJSqFGVbXwKMX88dqBNf7C3GXpWsGX0omsHkfrYm2L+aNyD+ocK/3J85xrZaplh3oA6uG0Zg==':
 raise ValueError('Expected ecdict 0.0.4 as published')
edits={}
for row in pathlib.Path(__file__).with_name('academic.tsv').read_text('utf8').splitlines():
 if not row or row.startswith('#'):continue
 term,gloss,ph,rel,phr,*_ = row.split('\t')+['']*4
 assert term not in edits
 edits[term]=(gloss,ph,list(filter(None,rel.split(','))),list(filter(None,phr.split(','))))
forced={w for _,_,related,phrases in edits.values() for w in related+phrases}|edits.keys()
ok=re.compile("[a-z]+(?:[' -][a-z]+){0,4}").fullmatch
han=re.compile('[一-鿿]').search
whitespace=re.compile(r'\s+')
wordpattern=re.compile(r'^([a-z]{1,6})\.\s*')
labels={'a':'adj','vt':'v','vi':'v','pl':'n','int':'interj','na':'','vbl':'v'}
def senses(t):
 parts={}
 for line in t.split('\\n'):
  line=line.strip()
  if not line or not han(line) or line.startswith('[') and len(parts):continue
  if re.search(r'的(?:复数|比较级|最高级|过去式|过去分词|现在分词|第三人称单数|ing形式)',line):continue
  pre=wordpattern.match(line)
  pos=pre[1] if pre else ''
  if pos:line=line[pre.end():]
  pos=labels.get(pos,pos)
  line=re.sub(r'^\[[^\]]+\]\s*','',line)
  line=re.sub(r'\.{2,}|…+','……',line)
  for s in re.split(r'[,，;；、]',line):
   s=s.strip().rstrip('。')
   if not han(s) or len(s)>22 or re.search(r'[<>\[\]{}=\\@]',s) or s.count('(')!=s.count(')') or s.count('（')!=s.count('）'):continue
   group=parts.setdefault(pos,[])
   if s not in group and len(group)<5:group.append(s)
  if len(parts)>=4:break
 return '|'.join((k+'. ' if k else '')+'；'.join(v) for k,v in parts.items())
phon_map=str.maketrans({"^":"g","ә":"ə","є":"e","ɡ":"g",":":"ː","'":"ˈ",".":"ˌ"})
def phon(p):
 return p.translate(phon_map) if p and len(p)<26 and not re.search(r'[,\[\] -]',p) and not han(p) else ''
items={}
phrases={}
alias={}
isform=set()
def read():
 with tarfile.open(src,'r:gz') as tf:
  with tf.extractfile('package/assets/ecdict.csv') as f:
   rows=csv.reader(io.TextIOWrapper(f,encoding='utf8',newline=''))
   next(rows)
   for w,ph,definition,t,_pos,collins,oxford,tag,bnc,frq,e,*_ in rows:
    word=w.lower()
    if len(word)>39 or not ok(word):continue
    rank=min(int(bnc or 0) or 90000,int(frq or 0) or 90000)
    common=bool(tag or oxford or collins or rank<90000)
    priority=(rank-(50000 if oxford or tag else 0)-(2000*int(collins or 0)))
    if w!=word and (word in items or word in phrases or not common and word not in forced):continue
    if not han(t):continue
    if ' ' in word:
     if not common and word not in forced and (t.startswith('[') or w!=word): continue
     phrases[word]=(t,common)
     continue
    if e:
     for field in e.split('/'):
      code,_,val=field.partition(':')
      if not val or val==word or not ok(val):continue
      if code=='0':
       isform.add(word)
       alias[word]=val
      elif code in ('p','d','i','3','s','r','t') and (common or word in forced):alias.setdefault(val,word)
    if not common and word not in forced and (word in isform or not e or not definition or not ph or t.startswith('[')): continue
    if not common and word not in forced and not any(k in e for k in ('s:','p:','i:')): continue
    if word in isform and word not in forced and (rank>5000 and not (tag or oxford or collins) or re.search('复数|过去式|现在分词|第三人称单数',t)):continue
    if w!=word and not (w.isupper() or tag or oxford or collins) and rank>8500:continue
    gloss=senses(t)
    if gloss:items[word]=(gloss,phon(ph),priority)
read()
for w,(gloss,ph,_,_) in edits.items(): items[w]=(gloss,ph,-100000)
# Prefer widely attested phrases with familiar individual components.
ranked=[]
for w,(t,important) in phrases.items():
 if w in edits:continue
 parts=w.split()
 if w not in forced and not important and not all(p in items and items[p][2]<24000 for p in parts): continue
 priority=sum(max(1,items.get(p,('', '',90000))[2]) for p in parts)
 ranked.append((0 if w in forced else 1 if important else 2,priority,len(w),w))
links=collections.defaultdict(list)
stop=set('the a an and or but it is he her they its up down in out of be with for this as on at not by to into all from off so no about other have one any than his that some we both'.split())
for typ,_,_,w in sorted(ranked)[:14500]:
 gloss=senses(phrases[w][0])
 if not gloss:continue
 items[w]=(gloss,'',100000)
 if typ<2 or any(s in stop for s in w.split()):
  for p in w.split():
   if p not in stop and len(p)>2:links[p].append(w)
families=collections.defaultdict(list)
for w in sorted(items,key=lambda x:(items[x][2],x)):
 gloss,_,prio=items[w]
 if ' ' in w or len(w)<6 or prio>30000:continue
 for suffix,base,part,basepart in [('ly','','adv.','adj.'),('ily','y','adv.','adj.'),('ness','','n.','adj.'),('iness','y','n.','adj.'),('ment','','n.','v.'),('ation','ate','n.','v.'),('ion','e','n.','v.'),('ity','e','n.','adj.'),('ity','','n.','adj.'),('ability','able','n.','adj.'),('ence','ent','n.','adj.'),('ance','ant','n.','adj.')]:
  if w.endswith(suffix) and part in gloss:
   k=w[:-len(suffix)]+base
   if len(k)>=4 and k in items and basepart in items[k][0]:
    families[w].append(k)
    families[k].append(w)
    break
def brief(key):
 return items[key][0].split('|')[0].split('；')[0]
def pack(keys):
 return [[k,brief(k)] for k in dict.fromkeys(keys) if k in items][:4]
result={}
for w,(gloss,ph,prio) in items.items():
 x=edits.get(w)
 related=pack(x[2] if x else families.get(w,[]))
 pairs=pack(x[3] if x else links.get(w,[])[:2]) if prio<10000 else []
 data=[ph,gloss]
 if related or pairs:data.append(related)
 if pairs:data.append(pairs)
 result[w]=data
for w,k in alias.items():
 if k in items and w not in items and w!=k: result[w]=k
for w,k in [('consequences','consequence'),('charges','charge'),('children','child'),('men','man'),('women','woman'),('went','go'),('feet','foot'),('ran','run'),('mice','mouse'),('were','be'),('was','be'),('are','be'),('am','be'),('been','be'),('teeth','tooth'),('policies','policy')]:
 if k in items:result[w]=k
for w in list(result):
 if isinstance(result[w],str) and not isinstance(result.get(result[w]),list):del result[w]
print('missing overrides',forced-items.keys())
print('dictionary',len(items),'phrases',sum(' ' in w for w in items),'aliases',len(result)-len(items),'related',sum(isinstance(v,list) and len(v)>2 and bool(v[2]) for v in result.values()),'links',sum(isinstance(v,list) and len(v)>3 for v in result.values()))
def serial(data):return json.dumps(data,separators=(',',':'),ensure_ascii=False).encode('utf8')
ranges=[]
sizes=[]
batch={}
weight=0
budget=sum(len(serial([w,v])) for w,v in result.items())/32
for w in sorted(result):
 if weight>=budget:
  out=gzip.compress(serial(batch),compresslevel=8,mtime=0)
  (dest/('%02d.json.gz'%len(ranges))).write_bytes(out)
  ranges.append(next(iter(batch)))
  sizes.append(len(out))
  batch={}
  weight=0
 batch[w]=result[w]
 weight+=len(serial([w,result[w]]))
if batch:
 out=gzip.compress(serial(batch),compresslevel=8,mtime=0)
 (dest/('%02d.json.gz'%len(ranges))).write_bytes(out)
 ranges.append(next(iter(batch)))
 sizes.append(len(out))
(dest/'ranges.json').write_bytes(serial(ranges))
print(ranges, len(ranges), sum(sizes),min(sizes),max(sizes))
