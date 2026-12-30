-- Security hardening migration:
-- 1. Remove user_metadata fallback from RLS and rely strictly on app_metadata.
-- 2. Replace wildcard ILIKE hostel matching with exact normalized matching.
-- 3. Enforce insert-time field invariants, payload bounds, and safe image MIME types.
-- 4. Prevent non-admins from modifying Closed/Escalated complaints or overwriting existing assignments.

create or replace function public.is_valid_complaint_media(media text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select
    coalesce(media, '') = ''
    or (
      octet_length(media) <= 2048
      and media ~ '^https://[^\s]+$'
    )
    or (
      octet_length(media) <= 3000000
      and media ~ '^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$'
    );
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
    and trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'hostel', '')) <> ''
    and (
      lower(trim(coalesce(building, ''))) = lower(trim(auth.jwt() -> 'app_metadata' ->> 'hostel'))
      or lower(trim(coalesce(location_type, ''))) = lower(trim(auth.jwt() -> 'app_metadata' ->> 'hostel'))
    )
  )
);

drop policy if exists "students_create_own_complaints" on public.complaints;
create policy "students_create_own_complaints" on public.complaints
for insert to authenticated
with check (
  coalesce(nullif(auth.jwt() -> 'app_metadata' ->> 'role', ''), 'student') = 'student'
  and created_by_user_id = auth.uid()
  and lower(coalesce(created_by_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  and status = 'Submitted'
  and coalesce(escalated, false) = false
  and assigned_to is null
  and coalesce(resolution_proof, '') = ''
);

drop policy if exists "staff_update_permitted_complaints" on public.complaints;
create policy "staff_update_permitted_complaints" on public.complaints
for update to authenticated
using (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  or (
    status not in ('Closed', 'Escalated')
    and (
      (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'faculty'
        and category <> 'Hostel'
        and coalesce(location_type, '') not ilike '%hostel%'
        and coalesce(building, '') not ilike '%hostel%'
      )
      or (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'warden'
        and trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'hostel', '')) <> ''
        and (
          lower(trim(coalesce(building, ''))) = lower(trim(auth.jwt() -> 'app_metadata' ->> 'hostel'))
          or lower(trim(coalesce(location_type, ''))) = lower(trim(auth.jwt() -> 'app_metadata' ->> 'hostel'))
        )
      )
    )
  )
)
with check (
  (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  or (
    status not in ('Closed', 'Escalated')
    and (
      (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'faculty'
        and category <> 'Hostel'
        and coalesce(location_type, '') not ilike '%hostel%'
        and coalesce(building, '') not ilike '%hostel%'
      )
      or (
        (auth.jwt() -> 'app_metadata' ->> 'role') = 'warden'
        and trim(coalesce(auth.jwt() -> 'app_metadata' ->> 'hostel', '')) <> ''
        and (
          lower(trim(coalesce(building, ''))) = lower(trim(auth.jwt() -> 'app_metadata' ->> 'hostel'))
          or lower(trim(coalesce(location_type, ''))) = lower(trim(auth.jwt() -> 'app_metadata' ->> 'hostel'))
        )
      )
    )
  )
);

create or replace function public.enforce_complaint_insert_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  caller_role text := coalesce(nullif(auth.jwt() -> 'app_metadata' ->> 'role', ''), 'student');
begin
  if caller_role <> 'student' then
    raise exception 'Only students may submit complaints.' using errcode = '42501';
  end if;

  if char_length(trim(coalesce(new.title, ''))) not between 1 and 200 then
    raise exception 'Complaint title must be between 1 and 200 characters.' using errcode = '23514';
  end if;

  if char_length(trim(coalesce(new.description, ''))) not between 1 and 5000 then
    raise exception 'Complaint description must be between 1 and 5000 characters.' using errcode = '23514';
  end if;

  if char_length(trim(coalesce(new.specific_location, ''))) not between 1 and 200 then
    raise exception 'Specific location must be between 1 and 200 characters.' using errcode = '23514';
  end if;

  if new.category not in (
    'Electrical', 'Network', 'Classroom', 'Security', 'Laboratory',
    'Hostel', 'Library', 'Washroom', 'Building'
  ) then
    raise exception 'Invalid complaint category.' using errcode = '23514';
  end if;

  if new.priority_score is null or new.priority_score < 0 or new.priority_score > 100 then
    raise exception 'Priority score must be between 0 and 100.' using errcode = '23514';
  end if;

  if not public.is_valid_complaint_media(new.image) then
    raise exception 'Invalid or oversized image payload.' using errcode = '23514';
  end if;

  if octet_length(coalesce(new.timeline::text, '[]')) > 20000 then
    raise exception 'Timeline payload is too large.' using errcode = '23514';
  end if;

  new.created_by_user_id := auth.uid();
  new.created_by_email := coalesce(auth.jwt() ->> 'email', '');
  new.status := 'Submitted';
  new.escalated := false;
  new.assigned_to := null;
  new.resolution_proof := '';
  new.priority := case
    when new.priority_score >= 80 then 'Critical'
    when new.priority_score >= 60 then 'High'
    when new.priority_score >= 40 then 'Medium'
    else 'Low'
  end;

  return new;
end;
$$;

drop trigger if exists enforce_complaint_insert_fields on public.complaints;
create trigger enforce_complaint_insert_fields
before insert on public.complaints
for each row execute function public.enforce_complaint_insert_fields();

create or replace function public.enforce_complaint_update_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  caller_role text := auth.jwt() -> 'app_metadata' ->> 'role';
begin
  if new.status not in ('Submitted', 'Assigned', 'In Progress', 'Resolved', 'Escalated', 'Closed') then
    raise exception 'Invalid complaint status.' using errcode = '23514';
  end if;

  if not public.is_valid_complaint_media(new.resolution_proof) then
    raise exception 'Invalid or oversized resolution proof payload.' using errcode = '23514';
  end if;

  if octet_length(coalesce(new.timeline::text, '[]')) > 20000 then
    raise exception 'Timeline payload is too large.' using errcode = '23514';
  end if;

  if caller_role = 'admin' then
    return new;
  end if;

  if caller_role not in ('faculty', 'warden') then
    raise exception 'This role cannot update complaints.' using errcode = '42501';
  end if;

  if old.status in ('Closed', 'Escalated') then
    raise exception 'Closed or escalated complaints can only be modified by admins.' using errcode = '42501';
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

  if nullif(trim(coalesce(old.assigned_to, '')), '') is not null and new.assigned_to is distinct from old.assigned_to then
    raise exception 'Already assigned complaints cannot be reassigned by non-admins.' using errcode = '42501';
  end if;

  if new.status in ('Escalated', 'Closed') then
    raise exception 'Only admins may escalate or close complaints.' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_complaint_update_fields on public.complaints;
create trigger enforce_complaint_update_fields
before update on public.complaints
for each row execute function public.enforce_complaint_update_fields();
