"""Private loopback service for Pure Practice. No request logging or password handling."""
import base64, contextlib, email.message, hashlib, hmac, json, os, re, secrets, smtplib
import sqlite3, ssl, threading, time, unicodedata, uuid
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import Request, build_opener, HTTPRedirectHandler, ProxyHandler
from urllib.error import HTTPError
from urllib.parse import urlencode

API='https://jknifozlymaxpcyaowgk.supabase.co'
ORIGINS={'https://wk2026.cn','https://www.wk2026.cn','https://future2025shenzhen.github.io'}
LINK='https://wk2026.cn/reset.html#'
DB='/var/lib/wk2026-recovery/state.sqlite'
pool=ThreadPoolExecutor(2)
class Reject(Exception):pass
def need(ok,status=400):
 if not ok:raise Reject(status)
class Strict(HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
def call(path,body=None,token=None,method=None):
 headers={'apikey':cfg['public'] if token else cfg['secret'],'Content-Type':'application/json','User-Agent':'PurePracticeRecovery/1'}
 if token:headers['Authorization']='Bearer '+token
 req=Request(API+path,headers=headers,data=json.dumps(body).encode() if body is not None else None,method=method)
 with build_opener(Strict(),ProxyHandler({})).open(req,timeout=8) as r:
  return json.loads(r.read(131072))
def mail(to,subject,text):
 m=email.message.EmailMessage()
 m['From']=cfg['sender'];m['To']=to;m['Subject']='Pure Practice · '+subject
 m.set_content(text+'\n\n如果这不是你的操作，请忽略本邮件。请勿转发验证码或链接。')
 with smtplib.SMTP_SSL('smtp.163.com',465,timeout=12,context=ssl.create_default_context()) as s:
  s.login(cfg['sender'],cfg['smtp']);s.send_message(m)
def digest(value):
 return hmac.digest(cfg['salt'].encode(),value.encode(),'sha256').hex()
def nick(value):
 value=unicodedata.normalize('NFKC',value.strip()).lower()
 need(re.fullmatch('[a-z0-9_一-鿿]{2,20}',value))
 return value
def address(v):
 v=v.strip().lower()
 need(len(v)<=254 and '..' not in v and not v.startswith('.') and '.@' not in v and
    re.fullmatch(r"[a-z0-9!#$%&'*+/=?^_`{|}~.\-]{1,64}@(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}",v) and
    not v.endswith('@accounts.example.com'))
 return v
def who(name):
 rows=call('/rest/v1/pp_profiles?'+urlencode({'select':'id','nickname_key':'eq.'+name,'limit':'1'}))
 if len(rows)!=1:return None
 uid=str(uuid.UUID(rows[0]['id']))
 u=call('/auth/v1/admin/users/'+uid)
 internal=hashlib.sha256(name.encode()).hexdigest()+'@accounts.example.com'
 need(u['id']==uid and u['email']==internal and u.get('email_confirmed_at'))
 return u
def admin(uid):
 return bool(call('/rest/v1/pp_admins?select=user_id&user_id=eq.'+str(uuid.UUID(uid))))
def authenticated(token,fresh=False):
 need(token and re.fullmatch(r'[\w.\-]+',token) and len(token)<=16384,401)
 try:u=call('/auth/v1/user',token=token)
 except HTTPError:raise Reject(401)
 need(u.get('email','').endswith('@accounts.example.com') and u.get('email_confirmed_at'),403)
 if fresh:
  # Supabase has verified this bearer token. Require a recent password authentication.
  claim=json.loads(base64.urlsafe_b64decode(token.split('.')[1]+'==='))
  need(claim.get('sub')==u['id'] and claim.get('iss')==API+'/auth/v1' and
    any(r.get('method')=='password' and -15<=time.time()-r['timestamp']<240 for r in claim.get('amr',[])),401)
 return u
def verified(u):
 return (u.get('app_metadata') or {}).get('pp_recovery_email') or ''
@contextlib.contextmanager
def tx():
 with contextlib.closing(sqlite3.connect(DB,timeout=6)) as c:
  with c:
   c.execute('begin immediate')
   now=int(time.time())
   c.execute('delete from limits where expires<=?',(now,))
   c.execute('delete from challenges where expires<=?',(now,))
   yield c,now
def setup():
 with contextlib.closing(sqlite3.connect(DB)) as c:
  c.executescript("""create table if not exists limits(k text primary key, n integer, expires integer);
  create table if not exists challenges(k text primary key, owner text, proof text, expires integer);
  create index if not exists by_owner on challenges(owner);""")
def limit(key,max_n,seconds):
 key=digest(key)
 with tx() as (c,t):
  count=c.execute('select n from limits where k=?',(key,)).fetchone()
  need(not count or count[0]<max_n,429)
  c.execute('insert into limits values(?,1,?) on conflict(k) do update set n=n+1',(key,t+seconds))
def issue(key,owner,proof,ttl):
 with tx() as (c,now):
  c.execute('delete from challenges where owner=?',(digest(owner),))
  c.execute('insert into challenges values(?,?,?,?)',(digest(key),digest(owner),digest(proof),now+ttl))
def consume(key,owner,proof):
 with tx() as (c,now):
  row=c.execute('select owner,proof from challenges where k=?',(digest(key),)).fetchone()
  need(row and hmac.compare_digest(row[0],digest(owner)) and hmac.compare_digest(row[1],digest(proof)))
  c.execute('delete from challenges where k=?',(digest(key),))
def fingerprint(u):
 return u['id']+'|'+u['email']+'|'+verified(u)
def ticket(u):
 value=secrets.token_urlsafe(32)
 issue('link:'+value,'reset:'+u['id'],fingerprint(u),900)
 return LINK+value
def send_reset(name,email):
 try:
  u=who(name)
  if not u or verified(u)!=email:return
  limit('deliver:'+email,4,3600);limit('global',60,3600)
  mail(email,'重设密码','你申请了重设密码。请在 15 分钟内打开以下一次性链接，并输入账户昵称和新密码。\n'+ticket(u))
 except Exception:print('Recovery email was not delivered',flush=True)
def handle(action,data,token,ip):
 limit('ip:'+ip,65,600)
 if action=='request':
  name=nick(data['nickname']);email=address(data['email'])
  limit('request:'+ip,12,600);limit('request-mail:'+email,5,3600);limit('request-name:'+name,6,3600)
  limit('pending',150,600)
  # Never reveal whether a profile or a verified address matched.
  pool.submit(send_reset,name,email);return {'ok':True}
 if action=='redeem':
  value=data['ticket'];need(re.fullmatch('[A-Za-z0-9_-]{43}',value))
  limit('redeem:'+ip,12,600)
  with tx() as (c,t):need(c.execute('select 1 from challenges where k=?',(digest('link:'+value),)).fetchone())
  u=who(nick(data['nickname']));need(u)
  consume('link:'+value,'reset:'+u['id'],fingerprint(u))
  proof=call('/auth/v1/admin/generate_link',{'type':'recovery','email':u['email']})
  need(proof.get('id',proof.get('user',{}).get('id'))==u['id'] and proof.get('hashed_token'),503)
  return {'hash':proof['hashed_token'],'uid':u['id']}
 need(action in ('admin','bind','verify','status'))
 u=authenticated(token,action in ('admin','bind'));uid=u['id']
 if action=='status':
  v=verified(u);return {'hint':v[:1]+'•••@'+v.split('@')[-1][:1]+'•••' if v else ''}
 if action=='admin':
  need(admin(uid),403);limit('admin:'+uid,8,900)
  other=who(nick(data['nickname']))
  need(other and other['id']==data['uid'] and uid!=other['id'] and not admin(other['id']),403)
  return {'link':ticket(other)}
 email=address(data['email'])
 if action=='bind':
  limit('issue:'+uid,4,3600);limit('deliver:'+email,4,3600);limit('global',60,3600)
  code='%06d'%secrets.randbelow(1000000)
  issue('bind:'+uid,'verify:'+uid,email+'|'+code,600)
  mail(email,'验证找回邮箱','你的邮箱验证码为 '+code+'，10 分钟内有效。请在发起操作的账户页面输入。')
 else:
  limit('verify:'+uid,6,600)
  code=data['code'];need(re.fullmatch('[0-9]{6}',code))
  consume('bind:'+uid,'verify:'+uid,email+'|'+code)
  updated=call('/auth/v1/admin/users/'+str(uuid.UUID(uid)),{'app_metadata':{'pp_recovery_email':email}},method='PUT')
  need(updated['id']==uid and verified(updated)==email,503)
  with tx() as (c,t):c.execute('delete from challenges where owner=?',(digest('reset:'+uid),))
 return {'ok':True}
class Api(BaseHTTPRequestHandler):
 def log_message(self,*args):pass
 def reply(self,status,value=None):
  raw=json.dumps(value or {}).encode()
  self.send_response(status)
  origin=self.headers.get('Origin')
  if origin in ORIGINS:self.send_header('Access-Control-Allow-Origin',origin)
  self.send_header('Vary','Origin');self.send_header('Cache-Control','no-store')
  self.send_header('Access-Control-Allow-Methods','POST, OPTIONS')
  self.send_header('Access-Control-Allow-Headers','Content-Type, Authorization')
  self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(raw)))
  self.end_headers();self.wfile.write(raw)
 def do_OPTIONS(self):self.reply(200 if self.headers.get('Origin') in ORIGINS else 403)
 def do_POST(self):
  try:
   n=int(self.headers.get('Content-Length','0'))
   need(self.headers.get('Origin') in ORIGINS,403)
   need(self.headers.get_content_type()=='application/json' and 0<n<=2048)
   need(re.fullmatch('/api/recovery/[a-z]+',self.path))
   body=json.loads(self.rfile.read(n));need(isinstance(body,dict) and all(isinstance(x,str) for x in body.values()))
   result=handle(self.path.split('/')[-1],body,self.headers.get('Authorization','').removeprefix('Bearer '),self.headers['X-Recovery-IP'] or 'unknown')
  except Reject as e:return self.reply(e.args[0])
  except (ValueError,KeyError,TypeError):return self.reply(400)
  except Exception:return self.reply(503)
  self.reply(200,result)
if __name__=='__main__':
 cfg=json.loads((Path(os.environ['CREDENTIALS_DIRECTORY'])/'settings').read_bytes())
 setup()
 ThreadingHTTPServer(('127.0.0.1',18249),Api).serve_forever()
