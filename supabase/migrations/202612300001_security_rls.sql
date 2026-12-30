-- Ownership is recorded by immutable auth user ID, not by browser supplied name/email.
alter table public.complaints
  add column if not exists created_by_user_id uuid references auth.users(id) on delete set null;

-- Associate legacy complaints when their recorded email matches an Auth account.
update public.complaints c
set created_by_user_id = u.id
from auth.users u
where c.created_by_user_id is null
  and c.created_by_email is not null
  and lower(c.created_by_email) = lower(u.email);

alter table public.complaints enable row level security;

-- Remove legacy policies so a permissive older policy cannot OR-bypass these rules.
do $$
declare existing_policy record;
begin
  for existing_policy in
    select policyname from pg_policies
    where schemaname = 'public' and tablename = 'complaints'
  loop
    execute format('drop policy %I on public.complaints', existing_policy.policyname);
  end loop;
end;
$$;

drop policy if exists "complaints_select_by_role" on public.complaints;
create policy "complaints_select_by_role" on public.complaints
for select to authenticated
using (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  or created_by_user_id = auth.uid()
  or (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'faculty'
    and category <> 'Hostel'
    and coalesce(location_type, '') not ilike '%hostel%'
    and coalesce(building, '') not ilike '%hostel%'
  )
  or (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'warden'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'hostel', '') <> ''
    and (
      coalesce(building, '') ilike '%' || (auth.jwt() -> 'app_metadata' ->> 'hostel') || '%'
      or coalesce(location_type, '') ilike '%' || (auth.jwt() -> 'app_metadata' ->> 'hostel') || '%'
    )
  )
);

drop policy if exists "students_create_own_complaints" on public.complaints;
create policy "students_create_own_complaints" on public.complaints
for insert to authenticated
with check (
  coalesce(auth.jwt() -> 'app_metadata' ->> 'role', auth.jwt() -> 'user_metadata' ->> 'role') = 'student'
  and created_by_user_id = auth.uid()
  and lower(coalesce(created_by_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

drop policy if exists "staff_update_permitted_complaints" on public.complaints;
create policy "staff_update_permitted_complaints" on public.complaints
for update to authenticated
using (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  or (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'faculty'
    and category <> 'Hostel'
    and coalesce(location_type, '') not ilike '%hostel%'
    and coalesce(building, '') not ilike '%hostel%'
  )
  or (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'warden'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'hostel', '') <> ''
    and (
      coalesce(building, '') ilike '%' || (auth.jwt() -> 'app_metadata' ->> 'hostel') || '%'
      or coalesce(location_type, '') ilike '%' || (auth.jwt() -> 'app_metadata' ->> 'hostel') || '%'
    )
  )
)
with check (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  or (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'faculty'
    and category <> 'Hostel'
    and coalesce(location_type, '') not ilike '%hostel%'
    and coalesce(building, '') not ilike '%hostel%'
  )
  or (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'warden'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'hostel', '') <> ''
    and (
      coalesce(building, '') ilike '%' || (auth.jwt() -> 'app_metadata' ->> 'hostel') || '%'
      or coalesce(location_type, '') ilike '%' || (auth.jwt() -> 'app_metadata' ->> 'hostel') || '%'
    )
  )
);

create or replace function public.enforce_complaint_update_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  caller_role text := auth.jwt() -> 'app_metadata' ->> 'role';
begin
  if caller_role = 'admin' then
    return new;
  end if;

  if caller_role not in ('faculty', 'warden') then
    raise exception 'This role cannot update complaints.' using errcode = '42501';
  end if;

  if row(new.id, new.title, new.description, new.category, new.location_type,
         new.specific_location, new.building, new.priority, new.priority_score,
         new.created_by, new.created_by_email, new.created_by_user_id, new.image,
         new.escalated, new.created_at)
     is distinct from
     row(old.id, old.title, old.description, old.category, old.location_type,
         old.specific_location, old.building, old.priority, old.priority_score,
         old.created_by, old.created_by_email, old.created_by_user_id, old.image,
         old.escalated, old.created_at) then
    raise exception 'Complaint identity and submitted fields are immutable.' using errcode = '42501';
  end if;

  if new.status not in ('Submitted', 'Assigned', 'In Progress', 'Resolved', 'Escalated', 'Closed') then
    raise exception 'Invalid complaint status.' using errcode = '23514';
  end if;
  if caller_role in ('faculty', 'warden') and new.status in ('Escalated', 'Closed') then
    raise exception 'Only admins may escalate or close complaints.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_complaint_update_fields on public.complaints;
create trigger enforce_complaint_update_fields
before update on public.complaints
for each row execute function public.enforce_complaint_update_fields();

-- No client role may delete complaints. Admins can close them through status updates.
drop policy if exists "complaints_delete_admin_only" on public.complaints;
