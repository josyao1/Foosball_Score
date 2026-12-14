-- Keep the existing RPC, revision checks, grants and previously saved absences.
create or replace function public.foos_valid_availability(value jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare
  start_day text := value->>'startDate';
  return_day text := value->>'returnDate';
begin
  if value is null then return true; end if;
  if jsonb_typeof(value) is distinct from 'object'
    or value->>'status' is distinct from 'out'
    or jsonb_typeof(value->'reason') is distinct from 'string'
    or char_length(value->>'reason')>48
    or jsonb_typeof(value->'returnDate') is distinct from 'string'
    or (value ? 'startDate' and jsonb_typeof(value->'startDate') is distinct from 'string')
  then return false; end if;
  if start_day is not null and (start_day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or to_char(start_day::date,'YYYY-MM-DD')<>start_day) then return false; end if;
  if return_day='' then return true; end if;
  if return_day !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return false; end if;
  return to_char(return_day::date,'YYYY-MM-DD')=return_day
    and (start_day is null or return_day::date>start_day::date);
exception when datetime_field_overflow or invalid_datetime_format then return false;
end;$$;

comment on column public.foos_players.availability is
  'Pacific dates. Out from startDate (immediate if omitted) until returnDate (manual clearance if empty).';
