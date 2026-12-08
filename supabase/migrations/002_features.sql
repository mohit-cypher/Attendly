-- Attendly migration 002: full feature set (safe to re-run)
-- Adds settings, notifications, announcements, audit trail, device history,
-- MFA-aware admin check, server-side rules, storage for photos, tighter grants.

----------------------------------------------------------------------
-- 1. Columns
----------------------------------------------------------------------
alter table office
  add column if not exists logo_url text,
  add column if not exists weekly_off int[] not null default '{0}',
  add column if not exists early_grace_min int not null default 0,
  add column if not exists half_day_enabled boolean not null default false,
  add column if not exists overtime_enabled boolean not null default false,
  add column if not exists max_accuracy_m int not null default 150,
  add column if not exists leave_types jsonb not null default
    '[{"key":"casual","name":"Casual leave","days":12},{"key":"sick","name":"Sick leave","days":8},{"key":"unpaid","name":"Unpaid leave","days":0}]'::jsonb;
alter table office drop constraint if exists office_radius_chk;
alter table office add constraint office_radius_chk check (radius_m between 10 and 5000);

alter table profiles
  add column if not exists photo_url text,
  add column if not exists must_change_pw boolean not null default false;

alter table devices
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by uuid,
  add column if not exists revoke_reason text;

alter table attendance
  add column if not exists source text not null default 'app',
  add column if not exists corrected_by uuid,
  add column if not exists corrected_at timestamptz;

alter table attendance_audit
  add column if not exists user_id uuid,
  add column if not exists day date,
  add column if not exists before jsonb,
  add column if not exists after jsonb;

alter table activity_log
  add column if not exists severity text not null default 'info',
  add column if not exists target uuid;
create index if not exists activity_log_created_idx on activity_log(created_at desc);
create index if not exists attendance_day_idx on attendance(day);

alter table leaves
  add column if not exists decided_at timestamptz,
  add column if not exists admin_note text;
do $$ declare c record; begin
  for c in select conname from pg_constraint
           where conrelid='public.leaves'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%casual%'
  loop execute format('alter table public.leaves drop constraint %I', c.conname); end loop;
end $$;
alter table leaves drop constraint if exists leaves_dates_chk;
alter table leaves add constraint leaves_dates_chk check (to_date >= from_date);

create table if not exists notifications(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  kind text, title text not null, body text,
  read boolean not null default false,
  created_at timestamptz not null default now());
create index if not exists notifications_user_idx on notifications(user_id, created_at desc);
alter table notifications enable row level security;

create table if not exists announcements(
  id uuid primary key default gen_random_uuid(),
  title text not null, body text, created_by uuid,
  created_at timestamptz not null default now());
alter table announcements enable row level security;

create sequence if not exists emp_seq start 1;

----------------------------------------------------------------------
-- 2. Helper functions
----------------------------------------------------------------------
create or replace function is_admin() returns boolean language sql security definer stable set search_path=public as $$
  select exists(select 1 from profiles p where p.id=auth.uid() and p.role in('super_admin','hr_admin') and p.active)
     and (coalesce(auth.jwt()->>'aal','aal1')='aal2'
          or not exists(select 1 from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified'))
$$;
create or replace function is_super() returns boolean language sql security definer stable set search_path=public as $$
  select is_admin() and exists(select 1 from profiles p where p.id=auth.uid() and p.role='super_admin')
$$;

create or replace function next_emp_code() returns text language plpgsql security definer set search_path=public as $$
declare c text;
begin
  loop
    c := 'ATD-' || lpad(nextval('emp_seq')::text, 3, '0');
    exit when not exists(select 1 from profiles where emp_code = c);
  end loop;
  return c;
end$$;

create or replace function _dist(a1 float8,o1 float8,a2 float8,o2 float8) returns float8 language sql immutable as $$
  select 2*6371000*asin(least(1, sqrt(power(sin(radians(a2-a1)/2),2)+cos(radians(a1))*cos(radians(a2))*power(sin(radians(o2-o1)/2),2))))
$$;

-- PIN check with attempt counting and 15-minute lockout after 5 wrong tries
create or replace function verify_pin(p_user uuid, p_pin text) returns text language plpgsql security definer set search_path=public,extensions as $$
declare pn pins; nf int;
begin
  select * into pn from pins where user_id=p_user for update;
  if pn.user_id is null or pn.pin_hash is null then return 'nopin'; end if;
  if pn.locked_until is not null and pn.locked_until>now() then return 'locked'; end if;
  if crypt(coalesce(p_pin,''), pn.pin_hash) <> pn.pin_hash then
    nf := coalesce(pn.fails,0)+1;
    update pins set fails=case when nf>=5 then 0 else nf end,
                    locked_until=case when nf>=5 then now()+interval '15 minutes' end where user_id=p_user;
    insert into activity_log(actor,action,detail,severity,target)
      values(p_user,'wrong_pin',jsonb_build_object('attempt',nf),case when nf>=3 then 'alert' else 'warning' end,p_user);
    if nf>=5 then
      insert into activity_log(actor,action,detail,severity,target) values(p_user,'pin_locked','{}'::jsonb,'alert',p_user);
    end if;
    return 'pin';
  end if;
  update pins set fails=0, locked_until=null where user_id=p_user;
  return 'ok';
end$$;

-- Device + location gate shared by precheck and mark_attendance
create or replace function _check_access(p_user uuid,p_device text,p_lat float8,p_lng float8,p_acc float8) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare o office; dv devices; dist float8;
begin
  if not exists(select 1 from profiles where id=p_user and active) then return jsonb_build_object('ok',false,'error','inactive'); end if;
  select * into o from office where id=1;
  if not exists(select 1 from devices where user_id=p_user and status='active') then
    return jsonb_build_object('ok',false,'error','no_device');
  end if;
  select * into dv from devices where user_id=p_user and status='active'
    and credential_hash=encode(digest(coalesce(p_device,''),'sha256'),'hex');
  if dv.id is null then
    insert into activity_log(actor,action,detail,severity,target) values(p_user,'unregistered_device_attempt','{}'::jsonb,'alert',p_user);
    return jsonb_build_object('ok',false,'error','device');
  end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    insert into activity_log(actor,action,detail,severity,target) values(p_user,'location_invalid','{}'::jsonb,'warning',p_user);
    return jsonb_build_object('ok',false,'error','location');
  end if;
  if o.max_accuracy_m>0 and (p_acc is null or p_acc>o.max_accuracy_m) then
    insert into activity_log(actor,action,detail,severity,target) values(p_user,'location_accuracy',jsonb_build_object('accuracy_m',round(coalesce(p_acc,-1)::numeric)),'warning',p_user);
    return jsonb_build_object('ok',false,'error','accuracy');
  end if;
  dist := _dist(p_lat,p_lng,o.lat,o.lng);
  if dist>o.radius_m then
    insert into activity_log(actor,action,detail,severity,target) values(p_user,'outside_radius',jsonb_build_object('distance_m',round(dist::numeric),'radius_m',o.radius_m),'warning',p_user);
    return jsonb_build_object('ok',false,'error','outside','distance_m',round(dist::numeric));
  end if;
  return jsonb_build_object('ok',true,'device_id',dv.id,'distance_m',round(dist::numeric));
end$$;

drop function if exists precheck_attendance(uuid,text,float8,float8);
create or replace function precheck_attendance(p_user uuid,p_device text,p_lat float8,p_lng float8,p_acc float8) returns jsonb language sql security definer set search_path=public,extensions as $$
  select _check_access(p_user,p_device,p_lat,p_lng,p_acc) - 'device_id'
$$;

----------------------------------------------------------------------
-- 3. Attendance (server-side only)
----------------------------------------------------------------------
drop function if exists mark_attendance(uuid,text,text,float8,float8,text);
create or replace function mark_attendance(p_user uuid,p_pin text,p_device text,p_lat float8,p_lng float8,p_acc float8,p_action text) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare o office; a jsonb; v text; v_now timestamptz := now(); d date; t time; st text; ci timestamptz; hrs numeric;
begin
  if p_action not in('in','out') then return jsonb_build_object('ok',false,'error','input'); end if;
  d := (v_now at time zone 'Asia/Kolkata')::date;
  t := (v_now at time zone 'Asia/Kolkata')::time;
  a := _check_access(p_user,p_device,p_lat,p_lng,p_acc);
  if not (a->>'ok')::boolean then return a; end if;
  v := verify_pin(p_user,p_pin);
  if v<>'ok' then return jsonb_build_object('ok',false,'error',v); end if;
  select * into o from office where id=1;
  update devices set last_seen=v_now where id=(a->>'device_id')::uuid;
  if p_action='in' then
    st := case when t > o.open_time + make_interval(mins=>o.grace_min) then 'late' else 'present' end;
    insert into attendance(user_id,day,check_in,in_dist_m,device_id,status,source)
      values(p_user,d,v_now,(a->>'distance_m')::int,(a->>'device_id')::uuid,st,'app')
      on conflict(user_id,day) do nothing;
    if not found then return jsonb_build_object('ok',false,'error','duplicate_checkin'); end if;
    insert into notifications(user_id,kind,title,body) values(p_user,'attendance','Checked in',
      'Check-in recorded at '||to_char(v_now at time zone 'Asia/Kolkata','HH12:MI AM'));
    if st='late' then
      insert into notifications(user_id,kind,title,body) values(p_user,'attendance','Late arrival',
        'You checked in after the grace period ('||o.grace_min||' min after '||to_char(o.open_time,'HH12:MI AM')||').');
    end if;
    return jsonb_build_object('ok',true,'action','in','status',st,'server_time',v_now);
  else
    update attendance set check_out=v_now,out_dist_m=(a->>'distance_m')::int
      where user_id=p_user and day=d and check_in is not null and check_out is null returning check_in into ci;
    if not found then
      if exists(select 1 from attendance where user_id=p_user and day=d and check_out is not null) then
        return jsonb_build_object('ok',false,'error','already_checked_out');
      end if;
      return jsonb_build_object('ok',false,'error','no_open_checkin');
    end if;
    hrs := round(extract(epoch from (v_now-ci))/3600, 2);
    insert into notifications(user_id,kind,title,body) values(p_user,'attendance','Checked out',
      'Check-out recorded at '||to_char(v_now at time zone 'Asia/Kolkata','HH12:MI AM')||'. Worked '||hrs||' h.');
    return jsonb_build_object('ok',true,'action','out','hours',hrs,'server_time',v_now);
  end if;
end$$;

drop function if exists register_device(uuid,text,text);
create or replace function register_device(p_user uuid,p_pin text,p_secret text,p_label text) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare v text;
begin
  if not exists(select 1 from profiles where id=p_user and active) then return jsonb_build_object('ok',false,'error','inactive'); end if;
  if length(coalesce(p_secret,''))<32 then return jsonb_build_object('ok',false,'error','input'); end if;
  if exists(select 1 from devices where user_id=p_user and status='active') then
    return jsonb_build_object('ok',false,'error','already_registered');
  end if;
  v := verify_pin(p_user,p_pin);
  if v<>'ok' then return jsonb_build_object('ok',false,'error',v); end if;
  begin
    insert into devices(user_id,credential_hash,label) values(p_user,encode(digest(p_secret,'sha256'),'hex'),left(coalesce(p_label,''),80));
  exception when unique_violation then
    return jsonb_build_object('ok',false,'error','already_registered');
  end;
  insert into activity_log(actor,action,detail,severity,target) values(p_user,'device_registered','{}'::jsonb,'info',p_user);
  insert into notifications(user_id,kind,title,body) values(p_user,'device','Device registered','This phone is now your registered attendance device.');
  return jsonb_build_object('ok',true);
end$$;

create or replace function admin_set_attendance(p_user uuid,p_day date,p_in timestamptz,p_out timestamptz,p_status text,p_remarks text,p_reason text) returns jsonb language plpgsql security definer set search_path=public as $$
declare o office; oldj jsonb; oldid uuid; r attendance; st text; t time;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if coalesce(trim(p_reason),'')='' then raise exception 'A reason is required for every manual change'; end if;
  if p_out is not null and p_in is null then raise exception 'A check-out needs a check-in'; end if;
  if p_out is not null and p_out<=p_in then raise exception 'Check-out must be after check-in'; end if;
  select to_jsonb(a), a.id into oldj, oldid from attendance a where a.user_id=p_user and a.day=p_day;
  if p_in is null then
    if oldid is null then return null; end if;
    delete from attendance where id=oldid;
    insert into attendance_audit(attendance_id,admin_id,action,reason,user_id,day,before,after)
      values(oldid,auth.uid(),'deleted',p_reason,p_user,p_day,oldj,null);
    insert into activity_log(actor,action,detail,severity,target) values(auth.uid(),'attendance_corrected',jsonb_build_object('day',p_day,'change','removed','reason',p_reason),'warning',p_user);
    return null;
  end if;
  select * into o from office where id=1;
  t := (p_in at time zone 'Asia/Kolkata')::time;
  st := coalesce(nullif(p_status,''), case when t > o.open_time + make_interval(mins=>o.grace_min) then 'late' else 'present' end);
  insert into attendance(user_id,day,check_in,check_out,status,source,remarks,corrected_by,corrected_at)
    values(p_user,p_day,p_in,p_out,st,case when oldid is null then 'manual' else 'corrected' end,nullif(trim(p_remarks),''),auth.uid(),now())
  on conflict(user_id,day) do update set check_in=excluded.check_in,check_out=excluded.check_out,status=excluded.status,
    source='corrected',remarks=excluded.remarks,corrected_by=auth.uid(),corrected_at=now()
  returning * into r;
  insert into attendance_audit(attendance_id,admin_id,action,reason,user_id,day,before,after)
    values(r.id,auth.uid(),case when oldid is null then 'manual_entry' else 'correction' end,p_reason,p_user,p_day,oldj,to_jsonb(r));
  insert into activity_log(actor,action,detail,severity,target) values(auth.uid(),'attendance_corrected',jsonb_build_object('day',p_day,'reason',p_reason),'warning',p_user);
  insert into notifications(user_id,kind,title,body) values(p_user,'attendance','Attendance updated by admin','Your record for '||p_day||' was updated. Reason: '||p_reason);
  return to_jsonb(r);
end$$;

----------------------------------------------------------------------
-- 4. Devices, PINs, profile helpers
----------------------------------------------------------------------
create or replace function decide_device_request(req uuid,approve boolean) returns void language plpgsql security definer set search_path=public as $$
declare r device_requests;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update device_requests set status=case when approve then 'approved' else 'rejected' end,decided_by=auth.uid(),decided_at=now()
    where id=req and status='pending' returning * into r;
  if r.id is null then return; end if;
  if approve then
    update devices set status='revoked',revoked_at=now(),revoked_by=auth.uid(),revoke_reason='Device change approved' where user_id=r.user_id and status='active';
  end if;
  insert into activity_log(actor,action,detail,severity,target) values(auth.uid(),'device_request_'||case when approve then 'approved' else 'rejected' end,jsonb_build_object('request',req),'info',r.user_id);
  insert into notifications(user_id,kind,title,body) values(r.user_id,'device',
    case when approve then 'Device change approved' else 'Device change rejected' end,
    case when approve then 'You can now register your new phone from the Device page.' else 'Your device-change request was not approved. Contact your admin.' end);
end$$;

create or replace function revoke_device(dev uuid,p_reason text) returns void language plpgsql security definer set search_path=public as $$
declare d devices;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update devices set status='revoked',revoked_at=now(),revoked_by=auth.uid(),revoke_reason=left(coalesce(nullif(trim(p_reason),''),'Revoked by admin'),200)
    where id=dev and status='active' returning * into d;
  if d.id is null then return; end if;
  insert into activity_log(actor,action,detail,severity,target) values(auth.uid(),'device_revoked',jsonb_build_object('device',dev,'reason',p_reason),'warning',d.user_id);
  insert into notifications(user_id,kind,title,body) values(d.user_id,'device','Device revoked','Your registered phone was revoked by an admin. Register a phone again from the Device page.');
end$$;

create or replace function update_my_profile(p_mobile text,p_photo text) returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'forbidden'; end if;
  if p_mobile is not null and p_mobile !~ '^[0-9+() -]{7,20}$' then raise exception 'Enter a valid mobile number'; end if;
  if p_photo is not null and p_photo !~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/avatars/' then raise exception 'Invalid photo'; end if;
  update profiles set mobile=coalesce(p_mobile,mobile), photo_url=coalesce(p_photo,photo_url) where id=auth.uid();
end$$;

create or replace function clear_must_change() returns void language sql security definer set search_path=public as $$
  update profiles set must_change_pw=false where id=auth.uid()
$$;

-- service role only: set/replace an employee PIN
create or replace function set_pin(uid uuid,pin text) returns void language sql security definer set search_path=public,extensions as $$
  insert into pins(user_id,pin_hash) values(uid,crypt(pin,gen_salt('bf')))
  on conflict(user_id) do update set pin_hash=excluded.pin_hash,fails=0,locked_until=null
$$;

----------------------------------------------------------------------
-- 5. Triggers (guard + audit)
----------------------------------------------------------------------
create or replace function guard_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null then
    if old.role='super_admin' and not is_super() then raise exception 'Only a super admin can change a super admin'; end if;
    if new.role is distinct from old.role and not is_super() then raise exception 'Only a super admin can change roles'; end if;
    if old.id=auth.uid() and new.role is distinct from old.role then raise exception 'You cannot change your own role'; end if;
    if old.id=auth.uid() and new.active is distinct from old.active and not new.active then raise exception 'You cannot deactivate yourself'; end if;
  end if;
  return new;
end$$;
drop trigger if exists t_guard_profile on profiles;
create trigger t_guard_profile before update on profiles for each row execute function guard_profile();

create or replace function log_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or not is_admin() then return new; end if;
  if new.active is distinct from old.active then
    insert into activity_log(actor,action,detail,severity,target) values(auth.uid(),case when new.active then 'employee_activated' else 'employee_deactivated' end,
      jsonb_build_object('name',new.full_name,'code',new.emp_code),'info',new.id);
  elsif (new.full_name,new.email,new.mobile,new.dept,new.title,new.joined) is distinct from (old.full_name,old.email,old.mobile,old.dept,old.title,old.joined) then
    insert into activity_log(actor,action,detail,severity,target) values(auth.uid(),'employee_updated',
      jsonb_build_object('name',new.full_name,'code',new.emp_code),'info',new.id);
  end if;
  return new;
end$$;
drop trigger if exists t_log_profile on profiles;
create trigger t_log_profile after update on profiles for each row execute function log_profile();

create or replace function leave_decided() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status is distinct from old.status then
    if new.status in('approved','rejected') then
      new.decided_by := auth.uid(); new.decided_at := now();
      insert into activity_log(actor,action,detail,severity,target) values(auth.uid(),'leave_'||new.status,
        jsonb_build_object('type',new.type,'from',new.from_date,'to',new.to_date),'info',new.user_id);
      insert into notifications(user_id,kind,title,body) values(new.user_id,'leave','Leave '||new.status,
        initcap(new.type)||' leave from '||new.from_date||' to '||new.to_date||' was '||new.status||'.');
    elsif new.status='cancelled' then
      insert into activity_log(actor,action,detail,severity,target) values(auth.uid(),'leave_cancelled',
        jsonb_build_object('type',new.type,'from',new.from_date,'to',new.to_date),'info',new.user_id);
    end if;
  end if;
  return new;
end$$;
drop trigger if exists t_leave_decided on leaves;
create trigger t_leave_decided before update on leaves for each row execute function leave_decided();

create or replace function log_holiday() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then return coalesce(new,old); end if;
  if tg_op='DELETE' then
    insert into activity_log(actor,action,detail,severity) values(auth.uid(),'holiday_removed',jsonb_build_object('day',old.day,'name',old.name),'info');
    return old;
  end if;
  insert into activity_log(actor,action,detail,severity) values(auth.uid(),'holiday_added',jsonb_build_object('day',new.day,'name',new.name),'info');
  return new;
end$$;
drop trigger if exists t_log_holiday on holidays;
create trigger t_log_holiday after insert or delete on holidays for each row execute function log_holiday();

create or replace function log_office() returns trigger language plpgsql security definer set search_path=public as $$
declare ch jsonb;
begin
  select coalesce(jsonb_agg(k),'[]'::jsonb) into ch from jsonb_object_keys(to_jsonb(new)) as k where to_jsonb(new)->k is distinct from to_jsonb(old)->k;
  if jsonb_array_length(ch)>0 then
    insert into activity_log(actor,action,detail,severity) values(auth.uid(),'settings_changed',jsonb_build_object('fields',ch),'warning');
  end if;
  return new;
end$$;
drop trigger if exists t_log_office on office;
create trigger t_log_office after update on office for each row execute function log_office();

create or replace function log_announcement() returns trigger language plpgsql security definer set search_path=public as $$
begin
  new.created_by := coalesce(new.created_by, auth.uid());
  insert into activity_log(actor,action,detail,severity) values(auth.uid(),'announcement_posted',jsonb_build_object('title',new.title),'info');
  return new;
end$$;
drop trigger if exists t_log_announcement on announcements;
create trigger t_log_announcement before insert on announcements for each row execute function log_announcement();

----------------------------------------------------------------------
-- 6. Row Level Security policies
----------------------------------------------------------------------
drop policy if exists c_lv on leaves;
create policy c_lv on leaves for update using (user_id=auth.uid() and status='pending') with check (user_id=auth.uid() and status='cancelled');
drop policy if exists r_ann on announcements;
create policy r_ann on announcements for select to authenticated using (true);
drop policy if exists w_ann on announcements;
create policy w_ann on announcements for all to authenticated using (is_admin()) with check (is_admin());
drop policy if exists r_not on notifications;
create policy r_not on notifications for select to authenticated using (user_id=auth.uid());
drop policy if exists u_not on notifications;
create policy u_not on notifications for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
-- admins can see the audit trail of corrections and all notifications they sent themselves (none)

----------------------------------------------------------------------
-- 7. Storage: profile photos and company logo
----------------------------------------------------------------------
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('avatars','avatars',true,1048576,array['image/png','image/jpeg','image/webp'])
on conflict(id) do update set file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "avatars insert" on storage.objects;
create policy "avatars insert" on storage.objects for insert to authenticated
  with check (bucket_id='avatars' and (is_admin() or (storage.foldername(name))[1]=auth.uid()::text));
drop policy if exists "avatars update" on storage.objects;
create policy "avatars update" on storage.objects for update to authenticated
  using (bucket_id='avatars' and (is_admin() or (storage.foldername(name))[1]=auth.uid()::text));
drop policy if exists "avatars delete" on storage.objects;
create policy "avatars delete" on storage.objects for delete to authenticated
  using (bucket_id='avatars' and (is_admin() or (storage.foldername(name))[1]=auth.uid()::text));
drop policy if exists "avatars select" on storage.objects;
create policy "avatars select" on storage.objects for select to authenticated using (bucket_id='avatars');

----------------------------------------------------------------------
-- 8. Grants (least privilege; this block must stay last)
----------------------------------------------------------------------
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on pins from authenticated;
revoke insert,update,delete,truncate on attendance,attendance_audit,activity_log,devices from authenticated;
revoke update,delete,truncate on device_requests from authenticated;
revoke insert,delete,truncate on notifications from authenticated;
revoke update on notifications from authenticated;
grant update(read) on notifications to authenticated;
revoke select on devices from authenticated;
grant select(id,user_id,label,status,registered_at,last_seen,revoked_at,revoked_by,revoke_reason) on devices to authenticated;
revoke truncate on all tables in schema public from authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function is_admin(), is_super(), decide_device_request(uuid,boolean), revoke_device(uuid,text),
  admin_set_attendance(uuid,date,timestamptz,timestamptz,text,text,text), update_my_profile(text,text), clear_must_change() to authenticated;
