-- SyncChord v2: Centralized Church Song Repository, Singer Keys & Linked Songbanks
-- Additive migration preserving all 001_initial_schema.sql tables and RPCs.

-- ============================================================================
-- 1. TABLES
-- ============================================================================

create table if not exists public.churches (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  location text not null default '',
  admin_code text unique not null,
  leader_code text unique not null,
  member_code text unique not null,
  created_at timestamptz not null default now()
);

create table if not exists public.church_devices (
  church_id uuid not null references public.churches(id) on delete cascade,
  device_id text not null,
  member_id uuid unique not null default gen_random_uuid(),
  stage_name text not null check (char_length(trim(stage_name)) > 0),
  role text not null check (role in ('admin', 'leader', 'member')),
  last_seen timestamptz not null default now(),
  primary key (church_id, device_id)
);

create table if not exists public.church_singers (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  vocal_tag text not null default '',
  created_at timestamptz not null default now()
);

create unique index if not exists idx_church_singers_unique_name
  on public.church_singers (church_id, lower(trim(name)));

create table if not exists public.church_songs (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  artist text not null default '',
  default_key text not null default 'C',
  tempo_bpm int not null default 120 check (tempo_bpm between 20 and 300),
  chordpro_content text not null default '',
  added_by_name text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_church_songs_title
  on public.church_songs (church_id, title);

create table if not exists public.church_song_singer_keys (
  id uuid primary key default gen_random_uuid(),
  church_id uuid not null references public.churches(id) on delete cascade,
  church_song_id uuid not null references public.church_songs(id) on delete cascade,
  singer_id uuid not null references public.church_singers(id) on delete cascade,
  preferred_key text not null,
  capo_fret int not null default 0 check (capo_fret between 0 and 11),
  notes text not null default '',
  last_sung_at date,
  times_sung int not null default 0 check (times_sung >= 0),
  updated_at timestamptz not null default now(),
  unique (church_song_id, singer_id)
);

create index if not exists idx_singer_keys_church_song
  on public.church_song_singer_keys (church_id, church_song_id);

create index if not exists idx_singer_keys_singer
  on public.church_song_singer_keys (church_id, singer_id);

-- Link Songbanks optionally to a parent Church
alter table public.songbanks
  add column if not exists church_id uuid references public.churches(id) on delete set null;

create index if not exists idx_songbanks_church
  on public.songbanks (church_id);

-- ============================================================================
-- 2. STRICT RLS (ZERO DIRECT ANON/AUTHENTICATED TABLE ACCESS)
-- ============================================================================

alter table public.churches enable row level security;
alter table public.church_devices enable row level security;
alter table public.church_singers enable row level security;
alter table public.church_songs enable row level security;
alter table public.church_song_singer_keys enable row level security;

revoke all on table public.churches from anon, authenticated;
revoke all on table public.church_devices from anon, authenticated;
revoke all on table public.church_singers from anon, authenticated;
revoke all on table public.church_songs from anon, authenticated;
revoke all on table public.church_song_singer_keys from anon, authenticated;

-- ============================================================================
-- 3. INTERNAL SANITIZATION HELPERS
-- ============================================================================

create or replace function public._sanitize_church_for_role(
  p_church public.churches,
  p_role text
) returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'id', p_church.id,
    'name', p_church.name,
    'location', p_church.location,
    'admin_code', case when p_role = 'admin' then p_church.admin_code else null end,
    'leader_code', case when p_role in ('admin', 'leader') then p_church.leader_code else null end,
    'member_code', p_church.member_code,
    'created_at', p_church.created_at
  );
$$;

create or replace function public._sanitize_church_device(
  p_dev public.church_devices
) returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'church_id', p_dev.church_id,
    'member_id', p_dev.member_id,
    'stage_name', p_dev.stage_name,
    'role', p_dev.role,
    'last_seen', p_dev.last_seen
  );
$$;

revoke all on function public._sanitize_church_for_role(public.churches, text) from public, anon, authenticated;
revoke all on function public._sanitize_church_device(public.church_devices) from public, anon, authenticated;

-- ============================================================================
-- 4. PUBLIC SECURITY DEFINER RPCS
-- ============================================================================

create or replace function public.create_church(
  p_id uuid,
  p_name text,
  p_location text,
  p_admin_code text,
  p_leader_code text,
  p_member_code text,
  p_device_id text,
  p_stage_name text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_church public.churches%rowtype;
  v_dev public.church_devices%rowtype;
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_stage text := trim(coalesce(p_stage_name, ''));
  v_admin text := upper(regexp_replace(trim(coalesce(p_admin_code, '')), '\s+', '', 'g'));
  v_leader text := upper(regexp_replace(trim(coalesce(p_leader_code, '')), '\s+', '', 'g'));
  v_member text := upper(regexp_replace(trim(coalesce(p_member_code, '')), '\s+', '', 'g'));
begin
  if v_clean_name = '' then raise exception 'Church name is required'; end if;
  if v_clean_stage = '' then raise exception 'Stage name is required'; end if;
  if trim(coalesce(p_device_id, '')) = '' then raise exception 'Device ID is required'; end if;

  if p_id is not null then
    select * into v_church from public.churches where id = p_id;
    if found then
      select * into v_dev
      from public.church_devices
      where church_id = v_church.id and device_id = p_device_id and role = 'admin';
      if not found then
        raise exception 'Church ID already exists';
      end if;
      return jsonb_build_object(
        'church', public._sanitize_church_for_role(v_church, 'admin'),
        'device', public._sanitize_church_device(v_dev)
      );
    end if;
  end if;

  insert into public.churches (id, name, location, admin_code, leader_code, member_code)
  values (
    coalesce(p_id, gen_random_uuid()),
    v_clean_name,
    trim(coalesce(p_location, '')),
    v_admin,
    v_leader,
    v_member
  )
  returning * into v_church;

  insert into public.church_devices (church_id, device_id, stage_name, role)
  values (v_church.id, p_device_id, v_clean_stage, 'admin')
  returning * into v_dev;

  return jsonb_build_object(
    'church', public._sanitize_church_for_role(v_church, 'admin'),
    'device', public._sanitize_church_device(v_dev)
  );
end;
$$;

create or replace function public.join_church(
  p_code text,
  p_device_id text,
  p_stage_name text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_church public.churches%rowtype;
  v_dev public.church_devices%rowtype;
  v_clean_code text := upper(regexp_replace(trim(coalesce(p_code, '')), '\s+', '', 'g'));
  v_clean_stage text := trim(coalesce(p_stage_name, ''));
  v_incoming_role text;
begin
  if v_clean_code = '' then raise exception 'Church code is required'; end if;
  if v_clean_stage = '' then raise exception 'Stage name is required'; end if;
  if trim(coalesce(p_device_id, '')) = '' then raise exception 'Device ID is required'; end if;

  select * into v_church
  from public.churches
  where upper(admin_code) = v_clean_code
     or upper(leader_code) = v_clean_code
     or upper(member_code) = v_clean_code;

  if not found then
    raise exception 'Invalid church code';
  end if;

  if upper(v_church.admin_code) = v_clean_code then
    v_incoming_role := 'admin';
  elsif upper(v_church.leader_code) = v_clean_code then
    v_incoming_role := 'leader';
  else
    v_incoming_role := 'member';
  end if;

  insert into public.church_devices (church_id, device_id, stage_name, role, last_seen)
  values (v_church.id, p_device_id, v_clean_stage, v_incoming_role, now())
  on conflict (church_id, device_id) do update set
    stage_name = excluded.stage_name,
    role = case
      when public.church_devices.role = 'admin' or excluded.role = 'admin' then 'admin'
      when public.church_devices.role = 'leader' or excluded.role = 'leader' then 'leader'
      else 'member'
    end,
    last_seen = now()
  returning * into v_dev;

  return jsonb_build_object(
    'church', public._sanitize_church_for_role(v_church, v_dev.role),
    'device', public._sanitize_church_device(v_dev)
  );
end;
$$;

create or replace function public.get_church_snapshot(
  p_church_id uuid,
  p_device_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_church public.churches%rowtype;
  v_dev public.church_devices%rowtype;
  v_mapped_bank_role text;
  v_singers jsonb;
  v_songs jsonb;
  v_keys jsonb;
  v_songbanks jsonb;
begin
  select * into v_dev
  from public.church_devices
  where church_id = p_church_id and device_id = p_device_id;

  if not found then
    raise exception 'Device not registered in Church';
  end if;

  update public.church_devices
  set last_seen = now()
  where church_id = p_church_id and device_id = p_device_id
  returning * into v_dev;

  select * into v_church from public.churches where id = p_church_id;
  if not found then raise exception 'Church not found'; end if;

  v_mapped_bank_role := case
    when v_dev.role = 'admin' then 'md'
    when v_dev.role = 'leader' then 'collaborator'
    else 'viewer'
  end;

  select coalesce(jsonb_agg(row_to_json(sg) order by sg.name asc), '[]'::jsonb)
  into v_singers
  from public.church_singers sg
  where sg.church_id = p_church_id;

  select coalesce(jsonb_agg(row_to_json(cs) order by cs.title asc), '[]'::jsonb)
  into v_songs
  from public.church_songs cs
  where cs.church_id = p_church_id;

  select coalesce(jsonb_agg(row_to_json(sk) order by sk.updated_at desc), '[]'::jsonb)
  into v_keys
  from public.church_song_singer_keys sk
  where sk.church_id = p_church_id;

  select coalesce(
    jsonb_agg(
      public._sanitize_songbank_for_role(sb, v_mapped_bank_role) || jsonb_build_object('church_id', sb.church_id)
      order by sb.created_at desc
    ),
    '[]'::jsonb
  ) into v_songbanks
  from public.songbanks sb
  where sb.church_id = p_church_id;

  return jsonb_build_object(
    'church', public._sanitize_church_for_role(v_church, v_dev.role),
    'myDevice', public._sanitize_church_device(v_dev),
    'singers', v_singers,
    'songs', v_songs,
    'singerKeys', v_keys,
    'songbanks', v_songbanks
  );
end;
$$;

create or replace function public.create_church_songbank(
  p_church_id uuid,
  p_id uuid,
  p_name text,
  p_md_code text,
  p_collab_code text,
  p_view_code text,
  p_device_id text,
  p_stage_name text,
  p_realtime_topic uuid default null
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_church_dev public.church_devices%rowtype;
  v_bank public.songbanks%rowtype;
  v_bank_dev public.songbank_devices%rowtype;
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_stage text := trim(coalesce(p_stage_name, ''));
begin
  select * into v_church_dev
  from public.church_devices
  where church_id = p_church_id and device_id = p_device_id;

  if not found or v_church_dev.role not in ('admin', 'leader') then
    raise exception 'Permission denied: only Church Admins or Leaders can create Church Songbanks';
  end if;

  if v_clean_name = '' then raise exception 'Songbank name is required'; end if;

  if p_id is not null then
    select * into v_bank from public.songbanks where id = p_id;
    if found then
      select * into v_bank_dev from public.songbank_devices where songbank_id = v_bank.id and device_id = p_device_id;
      return jsonb_build_object(
        'songbank', public._sanitize_songbank_for_role(v_bank, coalesce(v_bank_dev.role, 'md')) || jsonb_build_object('church_id', v_bank.church_id),
        'device', public._sanitize_device(v_bank_dev)
      );
    end if;
  end if;

  insert into public.songbanks (id, church_id, name, md_master_code, collab_code, view_code, realtime_topic)
  values (
    coalesce(p_id, gen_random_uuid()),
    p_church_id,
    v_clean_name,
    upper(regexp_replace(trim(p_md_code), '\s+', '', 'g')),
    upper(regexp_replace(trim(p_collab_code), '\s+', '', 'g')),
    upper(regexp_replace(trim(p_view_code), '\s+', '', 'g')),
    coalesce(p_realtime_topic, gen_random_uuid())
  )
  returning * into v_bank;

  insert into public.songbank_devices (songbank_id, device_id, stage_name, role, can_add_songs, can_edit_songs, can_transpose_live)
  values (v_bank.id, p_device_id, coalesce(nullif(v_clean_stage, ''), v_church_dev.stage_name), 'md', true, true, true)
  returning * into v_bank_dev;

  return jsonb_build_object(
    'songbank', public._sanitize_songbank_for_role(v_bank, 'md') || jsonb_build_object('church_id', v_bank.church_id),
    'device', public._sanitize_device(v_bank_dev)
  );
end;
$$;

create or replace function public.open_church_songbank(
  p_church_id uuid,
  p_songbank_id uuid,
  p_device_id text,
  p_stage_name text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_church_dev public.church_devices%rowtype;
  v_bank public.songbanks%rowtype;
  v_bank_dev public.songbank_devices%rowtype;
  v_mapped_role text;
  v_can_edit boolean := false;
begin
  select * into v_church_dev
  from public.church_devices
  where church_id = p_church_id and device_id = p_device_id;

  if not found then
    raise exception 'Device is not registered in this Church';
  end if;

  select * into v_bank
  from public.songbanks
  where id = p_songbank_id and church_id = p_church_id;

  if not found then
    raise exception 'Songbank does not belong to this Church';
  end if;

  v_mapped_role := case
    when v_church_dev.role = 'admin' then 'md'
    when v_church_dev.role = 'leader' then 'collaborator'
    else 'viewer'
  end;
  v_can_edit := v_mapped_role in ('md', 'collaborator');

  insert into public.songbank_devices (
    songbank_id, device_id, stage_name, role, can_add_songs, can_edit_songs, can_transpose_live, last_seen
  ) values (
    v_bank.id,
    p_device_id,
    coalesce(nullif(trim(p_stage_name), ''), v_church_dev.stage_name),
    v_mapped_role,
    v_can_edit,
    v_can_edit,
    v_can_edit,
    now()
  )
  on conflict (songbank_id, device_id) do update set
    stage_name = excluded.stage_name,
    role = case
      when public.songbank_devices.role = 'md' or excluded.role = 'md' then 'md'
      when public.songbank_devices.role = 'collaborator' or excluded.role = 'collaborator' then 'collaborator'
      else 'viewer'
    end,
    can_add_songs = case
      when excluded.role = 'md' then true
      when public.songbank_devices.role = 'viewer' and excluded.role = 'collaborator' then true
      else public.songbank_devices.can_add_songs
    end,
    can_edit_songs = case
      when excluded.role = 'md' then true
      when public.songbank_devices.role = 'viewer' and excluded.role = 'collaborator' then true
      else public.songbank_devices.can_edit_songs
    end,
    can_transpose_live = case
      when excluded.role = 'md' then true
      when public.songbank_devices.role = 'viewer' and excluded.role = 'collaborator' then true
      else public.songbank_devices.can_transpose_live
    end,
    last_seen = now()
  returning * into v_bank_dev;

  return jsonb_build_object(
    'songbank', public._sanitize_songbank_for_role(v_bank, v_bank_dev.role) || jsonb_build_object('church_id', v_bank.church_id),
    'device', public._sanitize_device(v_bank_dev)
  );
end;
$$;

create or replace function public.upsert_church_singer(
  p_church_id uuid,
  p_device_id text,
  p_singer_id uuid,
  p_name text,
  p_vocal_tag text default ''
) returns public.church_singers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.church_devices%rowtype;
  v_singer public.church_singers%rowtype;
  v_clean_name text := trim(coalesce(p_name, ''));
begin
  if v_clean_name = '' then raise exception 'Singer name is required'; end if;

  select * into v_dev from public.church_devices
  where church_id = p_church_id and device_id = p_device_id;
  if not found or v_dev.role not in ('admin', 'leader') then
    raise exception 'Permission denied: cannot manage singers';
  end if;

  select * into v_singer
  from public.church_singers
  where church_id = p_church_id and lower(trim(name)) = lower(v_clean_name);

  if found and (p_singer_id is null or v_singer.id = p_singer_id) then
    update public.church_singers
    set name = v_clean_name, vocal_tag = trim(coalesce(p_vocal_tag, ''))
    where id = v_singer.id
    returning * into v_singer;
    return v_singer;
  end if;

  insert into public.church_singers (id, church_id, name, vocal_tag)
  values (coalesce(p_singer_id, gen_random_uuid()), p_church_id, v_clean_name, trim(coalesce(p_vocal_tag, '')))
  on conflict (id) do update set
    name = excluded.name,
    vocal_tag = excluded.vocal_tag
  returning * into v_singer;

  return v_singer;
end;
$$;

create or replace function public.delete_church_singer(
  p_church_id uuid,
  p_device_id text,
  p_singer_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.church_devices%rowtype;
begin
  select * into v_dev from public.church_devices
  where church_id = p_church_id and device_id = p_device_id;
  if not found or v_dev.role not in ('admin', 'leader') then
    raise exception 'Permission denied: cannot delete singers';
  end if;

  delete from public.church_singers where id = p_singer_id and church_id = p_church_id;
end;
$$;

create or replace function public.upsert_church_song(
  p_church_id uuid,
  p_device_id text,
  p_song_id uuid,
  p_title text,
  p_artist text,
  p_default_key text,
  p_tempo_bpm int,
  p_chordpro_content text
) returns public.church_songs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.church_devices%rowtype;
  v_song public.church_songs%rowtype;
  v_clean_title text := trim(coalesce(p_title, ''));
begin
  if v_clean_title = '' then raise exception 'Song title is required'; end if;

  select * into v_dev from public.church_devices
  where church_id = p_church_id and device_id = p_device_id;
  if not found or v_dev.role not in ('admin', 'leader') then
    raise exception 'Permission denied: cannot edit church songs';
  end if;

  insert into public.church_songs (
    id, church_id, title, artist, default_key, tempo_bpm, chordpro_content, added_by_name, updated_at
  ) values (
    coalesce(p_song_id, gen_random_uuid()),
    p_church_id,
    v_clean_title,
    coalesce(p_artist, ''),
    coalesce(nullif(trim(p_default_key), ''), 'C'),
    greatest(20, least(300, coalesce(p_tempo_bpm, 120))),
    coalesce(p_chordpro_content, ''),
    v_dev.stage_name,
    now()
  )
  on conflict (id) do update set
    title = excluded.title,
    artist = excluded.artist,
    default_key = excluded.default_key,
    tempo_bpm = excluded.tempo_bpm,
    chordpro_content = excluded.chordpro_content,
    updated_at = now()
  returning * into v_song;

  return v_song;
end;
$$;

create or replace function public.delete_church_song(
  p_church_id uuid,
  p_device_id text,
  p_song_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.church_devices%rowtype;
begin
  select * into v_dev from public.church_devices
  where church_id = p_church_id and device_id = p_device_id;
  if not found or v_dev.role not in ('admin', 'leader') then
    raise exception 'Permission denied: cannot delete church songs';
  end if;

  delete from public.church_songs where id = p_song_id and church_id = p_church_id;
end;
$$;

create or replace function public.upsert_singer_song_key(
  p_church_id uuid,
  p_device_id text,
  p_key_id uuid,
  p_church_song_id uuid,
  p_singer_id uuid,
  p_preferred_key text,
  p_capo_fret int default 0,
  p_notes text default '',
  p_last_sung_at date default null,
  p_times_sung int default 0
) returns public.church_song_singer_keys
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.church_devices%rowtype;
  v_key public.church_song_singer_keys%rowtype;
begin
  select * into v_dev from public.church_devices
  where church_id = p_church_id and device_id = p_device_id;
  if not found or v_dev.role not in ('admin', 'leader') then
    raise exception 'Permission denied: cannot edit singer keys';
  end if;

  if not exists (select 1 from public.church_songs where id = p_church_song_id and church_id = p_church_id) then
    raise exception 'Song does not belong to this Church';
  end if;
  if not exists (select 1 from public.church_singers where id = p_singer_id and church_id = p_church_id) then
    raise exception 'Singer does not belong to this Church';
  end if;

  insert into public.church_song_singer_keys (
    id, church_id, church_song_id, singer_id, preferred_key, capo_fret, notes, last_sung_at, times_sung, updated_at
  ) values (
    coalesce(p_key_id, gen_random_uuid()),
    p_church_id,
    p_church_song_id,
    p_singer_id,
    coalesce(nullif(trim(p_preferred_key), ''), 'C'),
    greatest(0, least(11, coalesce(p_capo_fret, 0))),
    coalesce(p_notes, ''),
    p_last_sung_at,
    greatest(0, coalesce(p_times_sung, 0)),
    now()
  )
  on conflict (church_song_id, singer_id) do update set
    preferred_key = excluded.preferred_key,
    capo_fret = excluded.capo_fret,
    notes = excluded.notes,
    last_sung_at = coalesce(excluded.last_sung_at, public.church_song_singer_keys.last_sung_at),
    times_sung = greatest(public.church_song_singer_keys.times_sung, excluded.times_sung),
    updated_at = now()
  returning * into v_key;

  return v_key;
end;
$$;

create or replace function public.delete_singer_song_key(
  p_church_id uuid,
  p_device_id text,
  p_key_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.church_devices%rowtype;
begin
  select * into v_dev from public.church_devices
  where church_id = p_church_id and device_id = p_device_id;
  if not found or v_dev.role not in ('admin', 'leader') then
    raise exception 'Permission denied: cannot delete singer key';
  end if;

  delete from public.church_song_singer_keys where id = p_key_id and church_id = p_church_id;
end;
$$;

create or replace function public.log_church_song_sung(
  p_church_id uuid,
  p_device_id text,
  p_key_id uuid,
  p_sung_date date default current_date
) returns public.church_song_singer_keys
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.church_devices%rowtype;
  v_key public.church_song_singer_keys%rowtype;
begin
  select * into v_dev from public.church_devices
  where church_id = p_church_id and device_id = p_device_id;
  if not found or v_dev.role not in ('admin', 'leader') then
    raise exception 'Permission denied: cannot log song history';
  end if;

  update public.church_song_singer_keys
  set
    times_sung = times_sung + 1,
    last_sung_at = coalesce(p_sung_date, current_date),
    updated_at = now()
  where id = p_key_id and church_id = p_church_id
  returning * into v_key;

  if not found then
    raise exception 'Singer key record not found';
  end if;

  return v_key;
end;
$$;

grant execute on function public.create_church(uuid, text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.join_church(text, text, text) to anon, authenticated;
grant execute on function public.get_church_snapshot(uuid, text) to anon, authenticated;
grant execute on function public.create_church_songbank(uuid, uuid, text, text, text, text, text, text, uuid) to anon, authenticated;
grant execute on function public.open_church_songbank(uuid, uuid, text, text) to anon, authenticated;
grant execute on function public.upsert_church_singer(uuid, text, uuid, text, text) to anon, authenticated;
grant execute on function public.delete_church_singer(uuid, text, uuid) to anon, authenticated;
grant execute on function public.upsert_church_song(uuid, text, uuid, text, text, text, int, text) to anon, authenticated;
grant execute on function public.delete_church_song(uuid, text, uuid) to anon, authenticated;
grant execute on function public.upsert_singer_song_key(uuid, text, uuid, uuid, uuid, text, int, text, date, int) to anon, authenticated;
grant execute on function public.delete_singer_song_key(uuid, text, uuid) to anon, authenticated;
grant execute on function public.log_church_song_sung(uuid, text, uuid, date) to anon, authenticated;
