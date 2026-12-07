-- Attendly schema: run in Supabase SQL editor
create extension if not exists pgcrypto with schema extensions;
create table office(id int primary key default 1 check(id=1),name text,address text,lat float8 not null default 28.6315,lng float8 not null default 77.2167,radius_m int not null default 100,open_time time default '09:00',close_time time default '18:00',grace_min int default 15,min_hours numeric default 8);
insert into office(name) values('Head Office');
create table profiles(id uuid primary key references auth.users on delete cascade,role text not null default 'employee' check(role in('super_admin','hr_admin','employee')),emp_code text unique,full_name text,email text,mobile text,dept text,title text,joined date,active bool default true);
create table pins(user_id uuid primary key references profiles on delete cascade,pin_hash text,fails int default 0,locked_until timestamptz);
create table devices(id uuid primary key default gen_random_uuid(),user_id uuid references profiles on delete cascade,credential_hash text not null,label text,status text default 'active' check(status in('active','revoked')),registered_at timestamptz default now(),last_seen timestamptz);
create unique index one_active_device on devices(user_id) where status='active';
create table device_requests(id uuid primary key default gen_random_uuid(),user_id uuid references profiles on delete cascade,reason text,status text default 'pending' check(status in('pending','approved','rejected')),decided_by uuid,decided_at timestamptz,created_at timestamptz default now());
create table attendance(id uuid primary key default gen_random_uuid(),user_id uuid references profiles on delete cascade,day date not null,check_in timestamptz,check_out timestamptz,in_dist_m int,out_dist_m int,device_id uuid,status text default 'present',remarks text,unique(user_id,day));
create table attendance_audit(id bigserial primary key,attendance_id uuid,admin_id uuid,action text,reason text,created_at timestamptz default now());
create table leaves(id uuid primary key default gen_random_uuid(),user_id uuid references profiles on delete cascade,type text check(type in('casual','sick','unpaid')),from_date date,to_date date,reason text,status text default 'pending' check(status in('pending','approved','rejected','cancelled')),decided_by uuid);
create table holidays(day date primary key,name text);
create table activity_log(id bigserial primary key,actor uuid,action text,detail jsonb,created_at timestamptz default now());

create function is_admin() returns bool language sql security definer stable set search_path=public as $$select exists(select 1 from profiles where id=auth.uid() and role in('super_admin','hr_admin') and active)$$;
alter table office enable row level security;alter table profiles enable row level security;alter table pins enable row level security;alter table devices enable row level security;alter table device_requests enable row level security;alter table attendance enable row level security;alter table attendance_audit enable row level security;alter table leaves enable row level security;alter table holidays enable row level security;alter table activity_log enable row level security;
-- pins: RLS on, no policies = unreadable by clients. attendance has no client write policy: only mark_attendance() writes.
create policy r_office on office for select to authenticated using(true);create policy w_office on office for update using(is_admin());
create policy r_prof on profiles for select using(id=auth.uid() or is_admin());create policy w_prof on profiles for all using(is_admin());
create policy r_dev on devices for select using(user_id=auth.uid() or is_admin());
create policy r_req on device_requests for select using(user_id=auth.uid() or is_admin());create policy i_req on device_requests for insert with check(user_id=auth.uid() and status='pending');
create policy r_att on attendance for select using(user_id=auth.uid() or is_admin());
create policy r_aud on attendance_audit for select using(is_admin());
create policy r_lv on leaves for select using(user_id=auth.uid() or is_admin());create policy i_lv on leaves for insert with check(user_id=auth.uid() and status='pending');create policy u_lv on leaves for update using(is_admin());
create policy r_hol on holidays for select to authenticated using(true);create policy w_hol on holidays for all using(is_admin());
create policy r_log on activity_log for select using(is_admin());

create function set_pin(uid uuid,pin text) returns void language sql security definer set search_path=public,extensions as $$insert into pins(user_id,pin_hash) values(uid,crypt(pin,gen_salt('bf'))) on conflict(user_id) do update set pin_hash=excluded.pin_hash,fails=0,locked_until=null$$;

create function register_device(p_user uuid,p_secret text,p_label text) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
begin
 if exists(select 1 from devices where user_id=p_user and status='active') then return jsonb_build_object('ok',false,'error','already_registered'); end if;
 insert into devices(user_id,credential_hash,label) values(p_user,encode(digest(p_secret,'sha256'),'hex'),p_label);
 insert into activity_log(actor,action) values(p_user,'device_registered');
 return jsonb_build_object('ok',true);end$$;

create function decide_device_request(req uuid,approve bool) returns void language plpgsql security definer set search_path=public as $$
declare r device_requests;
begin
 if not is_admin() then raise exception 'forbidden'; end if;
 update device_requests set status=case when approve then 'approved' else 'rejected' end,decided_by=auth.uid(),decided_at=now() where id=req and status='pending' returning * into r;
 if r.id is null then return; end if;
 if approve then update devices set status='revoked' where user_id=r.user_id and status='active'; end if;
 insert into activity_log(actor,action,detail) values(auth.uid(),'device_request_'||case when approve then 'approved' else 'rejected' end,jsonb_build_object('req',req));
end$$;

create function mark_attendance(p_user uuid,p_pin text,p_device text,p_lat float8,p_lng float8,p_action text) returns jsonb language plpgsql security definer set search_path=public,extensions as $$
declare o office;pn pins;dv devices;dist float8;d date:=(now() at time zone 'Asia/Kolkata')::date;t time:=(now() at time zone 'Asia/Kolkata')::time;
begin
 if not exists(select 1 from profiles where id=p_user and active) then return jsonb_build_object('ok',false,'error','inactive'); end if;
 select * into pn from pins where user_id=p_user;
 if pn.locked_until>now() then return jsonb_build_object('ok',false,'error','locked'); end if;
 select * into dv from devices where user_id=p_user and status='active' and credential_hash=encode(digest(coalesce(p_device,''),'sha256'),'hex');
 if dv.id is null then insert into activity_log(actor,action) values(p_user,'unregistered_device_attempt');return jsonb_build_object('ok',false,'error','device'); end if;
 if p_lat is null or p_lng is null then return jsonb_build_object('ok',false,'error','location'); end if;
 select * into o from office where id=1;
 dist:=2*6371000*asin(sqrt(power(sin(radians(p_lat-o.lat)/2),2)+cos(radians(o.lat))*cos(radians(p_lat))*power(sin(radians(p_lng-o.lng)/2),2)));
 if dist>o.radius_m then insert into activity_log(actor,action,detail) values(p_user,'outside_radius',jsonb_build_object('m',round(dist)));return jsonb_build_object('ok',false,'error','outside','distance_m',round(dist)); end if;
 if pn.pin_hash is null or crypt(coalesce(p_pin,''),pn.pin_hash)<>pn.pin_hash then
  update pins set fails=fails+1,locked_until=case when fails+1>=5 then now()+interval '15 min' end where user_id=p_user;
  insert into activity_log(actor,action) values(p_user,'wrong_pin');return jsonb_build_object('ok',false,'error','pin'); end if;
 update pins set fails=0,locked_until=null where user_id=p_user;update devices set last_seen=now() where id=dv.id;
 if p_action='in' then
  insert into attendance(user_id,day,check_in,in_dist_m,device_id,status) values(p_user,d,now(),round(dist),dv.id,case when t>o.open_time+make_interval(mins=>o.grace_min) then 'late' else 'present' end) on conflict(user_id,day) do nothing;
  if not found then return jsonb_build_object('ok',false,'error','duplicate_checkin'); end if;
 else
  update attendance set check_out=now(),out_dist_m=round(dist) where user_id=p_user and day=d and check_in is not null and check_out is null;
  if not found then return jsonb_build_object('ok',false,'error','no_open_checkin'); end if;
 end if;
 return jsonb_build_object('ok',true,'action',p_action,'server_time',now());
end$$;
revoke execute on function set_pin,register_device,mark_attendance from public,anon,authenticated;
grant execute on function set_pin,register_device,mark_attendance to service_role;
grant execute on function decide_device_request to authenticated;
