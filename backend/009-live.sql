-- Apply once, as project owner, in a transaction. No users or existing records are rewritten.
create schema if not exists pp_private;
revoke all on schema pp_private from public,anon,authenticated;
create table public.pp_live_revision (
 user_id uuid primary key references public.pp_profiles(id) on delete cascade,
 records bigint not null default 0, notes bigint not null default 0,
 exams bigint not null default 0, progress bigint not null default 0
);
alter table public.pp_live_revision enable row level security;
revoke all on public.pp_live_revision from public,anon,authenticated;
grant select on public.pp_live_revision to authenticated;
create policy pp_own_revision on public.pp_live_revision for select to authenticated
 using (user_id = (select auth.uid()));
create table pp_private.progress (
 uid uuid references public.pp_profiles(id) on delete cascade,
 k text not null, v jsonb, rev bigint not null, primary key(uid,k),unique(uid,rev)
);
alter table pp_private.progress enable row level security;
revoke all on pp_private.progress from public,anon,authenticated;
create function pp_private.signal_change() returns trigger
 language plpgsql security definer set search_path='' as $$
declare u uuid; kind text:=tg_argv[1];
begin
 if tg_op='UPDATE' and new is not distinct from old then return null; end if;
 u:=((case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end)->>tg_argv[0])::uuid;
 if not exists(select 1 from public.pp_profiles where id=u) then return null; end if;
 insert into public.pp_live_revision as r(user_id,records,notes,exams)
 values(u,(kind='records')::int,(kind='notes')::int,(kind='exams')::int)
 on conflict(user_id) do update set records=r.records+excluded.records,
 notes=r.notes+excluded.notes,exams=r.exams+excluded.exams;
 return null;
end $$;
revoke all on function pp_private.signal_change() from public,anon,authenticated;
create trigger pp_signal after insert or update or delete on public.pp_records
 for each row execute function pp_private.signal_change('user_id','records');
create trigger pp_signal after insert or update or delete on public.pp_practice_papers
 for each row execute function pp_private.signal_change('user_id','records');
create trigger pp_signal after insert or update or delete on public.pp_question_notes
 for each row execute function pp_private.signal_change('user_id','notes');
create trigger pp_signal after insert or update or delete on public.pp_exam_libraries
 for each row execute function pp_private.signal_change('owner_id','exams');
create trigger pp_signal after update of nickname on public.pp_profiles
 for each row execute function pp_private.signal_change('id','records');

create function public.pp_progress_since(p_after bigint) returns jsonb
 language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(q order by q.rev),'[]'::jsonb)
 from (select k,v,rev from pp_private.progress
 where uid=auth.uid() and rev>greatest(0,p_after) order by rev limit 12) q
$$;
create function public.pp_progress_write(p_key text,p_base bigint,p_value jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); cur pp_private.progress; n bigint;
begin
 if u is null or not exists(select 1 from public.pp_profiles where id=u)
 then raise sqlstate 'PT403' using message='请先登录'; end if;
 if p_base is null or p_base<0 or p_key is null or length(p_key)>255
 or p_key !~ '^(pp[.]review[.]v1:[A-Za-z0-9_.:-]+|pure-(quiz|sheets)-v1:[A-Za-z0-9-]+:[a-z0-9-]+)$'
 then raise sqlstate 'PT400' using message='记录编号无效'; end if;
 if p_value is not null then
  if octet_length(p_value::text)>524288 or p_value::text ~* '"(__proto__|prototype|constructor|access_token|refresh_token|password)"[[:space:]]*:'
  then raise sqlstate 'PT400' using message='记录过大或含有禁止字段'; end if;
  if p_key like 'pp.review.v1:%' then
   if jsonb_typeof(p_value)<>'number' or p_value::text !~ '^[0-9]{1,16}$' or p_value::text::numeric>9007199254740991 then raise sqlstate 'PT400'; end if;
  elsif jsonb_typeof(p_value)<>'object' or p_value->>'id' is distinct from split_part(p_key,':',3)
    or jsonb_typeof(p_value->'ids') is distinct from 'array' or jsonb_array_length(p_value->'ids')=0
    or exists(select from jsonb_array_elements(p_value->'ids') x where jsonb_typeof(x)<>'string')
    then raise sqlstate 'PT400' using message='答题记录格式无效'; end if;
 end if;
 insert into public.pp_live_revision(user_id) values(u) on conflict do nothing;
 perform 1 from public.pp_live_revision where user_id=u for update;
 select * into cur from pp_private.progress where uid=u and k=p_key;
 if cur.v is not distinct from p_value then
   return jsonb_build_object('ok',true,'rev',coalesce(cur.rev,0));
 end if;
 if p_base<>coalesce(cur.rev,0) then
  return jsonb_build_object('ok',false,'rev',cur.rev,'k',p_key,'v',cur.v);
 end if;
 if cur.rev is null and (select count(*) from pp_private.progress where uid=u)>=10000
 then raise sqlstate 'PT400' using message='记录数量达到上限'; end if;
 update public.pp_live_revision set progress=progress+1 where user_id=u returning progress into n;
 insert into pp_private.progress(uid,k,v,rev) values(u,p_key,p_value,n)
 on conflict(uid,k) do update set rev=excluded.rev,v=excluded.v;
 return jsonb_build_object('ok',true,'rev',n);
end $$;
revoke all on function public.pp_progress_since(bigint),public.pp_progress_write(text,bigint,jsonb) from public,anon,authenticated;
grant execute on function public.pp_progress_since(bigint),public.pp_progress_write(text,bigint,jsonb) to authenticated;
alter publication supabase_realtime add table public.pp_live_revision;
notify pgrst,'reload schema';
