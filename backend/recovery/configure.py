"""Read the project secret only from a private SSH pipe. Verify project access before installing."""
import sys,os,json,secrets,re,tempfile,subprocess,contextlib
from pathlib import Path
from urllib.request import Request,build_opener,HTTPRedirectHandler,ProxyHandler
class Strict(HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None
def main():
 os.umask(0o077)
 dest=Path('/etc/wk2026-recovery/settings')
 value=json.load(sys.stdin)
 key=value['secret']
 if not re.fullmatch(r'sb_secret_[A-Za-z0-9_-]{20,160}',key):return 'FORMAT'
 safe=json.loads(Path('/var/lib/wk2026-account-sync/ireland/account-config.json').read_bytes())
 if safe.get('supabaseUrl')!='https://jknifozlymaxpcyaowgk.supabase.co':return 'PROJECT'
 try:
  req=Request(safe['supabaseUrl']+'/auth/v1/admin/users?page=1&per_page=1',headers={'apikey':key,'User-Agent':'PurePracticeSetup/1'})
  with build_opener(Strict(),ProxyHandler({})).open(req,timeout=12) as response:
   if response.status!=200 or not json.load(response).get('users'):return 'PROJECT'
 except Exception:return 'PROJECT'
 def write(raw):
  with tempfile.NamedTemporaryFile(dir=dest.parent,delete=False) as f:
   f.write(raw)
  os.replace(f.name,dest)
 old=dest.read_bytes() if dest.exists() else None
 write(json.dumps(dict(secret=key,public=safe['publishableKey'],salt=secrets.token_urlsafe(40))).encode())
 try:
  subprocess.run(['systemctl','enable','--now','wk2026-recovery.service'],check=True,capture_output=True)
  subprocess.run(['systemctl','restart','wk2026-recovery.service'],check=True,capture_output=True)
  import time,socket
  time.sleep(1)
  with socket.create_connection(('127.0.0.1',18249),timeout=3):pass
 except Exception:
  if old:write(old)
  else:dest.unlink(missing_ok=True)
  subprocess.run(['systemctl','restart','wk2026-recovery.service'],capture_output=True)
  return 'SYSTEM'
 return 'OK'
if __name__=='__main__':
 try:print(main())
 except Exception:print('FAILED')
