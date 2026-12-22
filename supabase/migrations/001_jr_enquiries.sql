-- Apply once using the Supabase SQL Editor or migration workflow.
-- This is a new table; no pre-existing data is removed.
begin;
create table if not exists public.jr_enquiries (
  id uuid primary key default gen_random_uuid(),
  request_key text not null unique check (request_key ~ '^[a-zA-Z0-9_-]{16,128}$'),
  name text not null check (char_length(name) between 1 and 120),
  mobile text not null check (char_length(mobile) between 7 and 30),
  email text not null check (char_length(email) between 3 and 254),
  message text not null check (char_length(message) between 1 and 3000),
  created_at timestamptz not null default now()
);
alter table public.jr_enquiries enable row level security;
revoke all on table public.jr_enquiries from public, anon, authenticated;
grant select, insert on table public.jr_enquiries to service_role;
create index if not exists jr_enquiries_created_idx on public.jr_enquiries(created_at desc);

create or replace function public.jr_submit_enquiry(
  p_request_key text, p_name text, p_mobile text, p_email text, p_message text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $fn$
declare
  new_id uuid;
  previous public.jr_enquiries%rowtype;
begin
  insert into public.jr_enquiries(request_key,name,mobile,email,message)
    values (p_request_key,p_name,p_mobile,p_email,p_message)
    on conflict (request_key) do nothing
    returning id into new_id;
  if new_id is not null then
    return jsonb_build_object('id',new_id,'created',true);
  end if;
  select * into strict previous from public.jr_enquiries where request_key=p_request_key;
  if (previous.name,previous.mobile,previous.email,previous.message)
       is distinct from (p_name,p_mobile,p_email,p_message) then
    return jsonb_build_object('conflict',true);
  end if;
  return jsonb_build_object('id',previous.id,'created',false);
end;
$fn$;
revoke all on function public.jr_submit_enquiry(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.jr_submit_enquiry(text,text,text,text,text) to service_role;
commit;
