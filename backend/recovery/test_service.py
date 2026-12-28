"""Synthetic accounts only. No access to Supabase or a mail server."""
from pathlib import Path
import base64,json,tempfile,time,uuid,os
import service as s
with tempfile.TemporaryDirectory() as d:
 s.DB=os.path.join(d,'unit.db');s.cfg={'salt':'fixture-only'}
 s.setup()
 def user(n):
  return {'id':str(uuid.uuid4()),'email':s.hashlib.sha256(n.encode()).hexdigest()+'@accounts.example.com','email_confirmed_at':'test','app_metadata':{}}
 teacher=user('teacher');student=user('student')
 def login(u):
  payload={'sub':u['id'],'iss':s.API+'/auth/v1','amr':[{'method':'password','timestamp':int(time.time())}]}
  return 't.'+base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip('=')+'.sig'
 st,ad=login(student),login(teacher)
 def fake(path,body=None,token=None,method=None):
  if path=='/auth/v1/user':return {st:student,ad:teacher}[token]
  if path.startswith('/rest/v1/pp_profiles'):return [{'id':student['id']}]
  if path.startswith('/rest/v1/pp_admins'):return [{}] if path.endswith(teacher['id']) else []
  if path.endswith('/'+student['id']):
   if method=='PUT':student['app_metadata'].update(body['app_metadata'])
   return student
  if path.endswith('/generate_link'):
   assert body=={'email':student['email'],'type':'recovery'}
   return {'id':student['id'],'hashed_token':'synthetic'}
  raise AssertionError()
 s.call=fake
 def go(action,t='',**fields):return s.handle(action,fields,t,'test')
 def denied(action,t='',**fields):
  try:go(action,t,**fields)
  except s.Reject:return
  raise AssertionError('must reject '+action)
 denied('admin','',uid=student['id'],nickname='student')
 denied('admin',st,uid=student['id'],nickname='student')
 denied('admin',ad,uid=teacher['id'],nickname='student')
 denied('request','',nickname='student')
 a=go('admin',ad,uid=student['id'],nickname='student')['link'].split('#')[1]
 b=go('admin',ad,uid=student['id'],nickname='student')['link'].split('#')[1]
 denied('redeem',nickname='student',ticket=a)
 assert go('redeem',nickname='student',ticket=b)['uid']==student['id']
 denied('redeem',nickname='student',ticket=b)
 c=s.ticket(student).split('#')[1]
 with s.tx() as (db,t):db.execute('update challenges set expires=0')
 denied('redeem',nickname='student',ticket=c)
 assert b.encode() not in Path(s.DB).read_bytes()
 print('PASS verification, expiry, admin privilege, superseded links, replay and local privacy')
