-- SyncChord v1 Hardened Zero-Login Schema & RPC Layer
-- All client reads and writes flow through SECURITY DEFINER RPCs.
-- Raw table SELECT/INSERT/UPDATE/DELETE access is revoked from anon/authenticated.

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

create table if not exists public.songbanks (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  md_master_code text unique not null,
  collab_code text unique not null,
  view_code text unique not null,
  realtime_topic uuid unique not null default gen_random_uuid(),
  is_public_repo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.songbank_devices (
  songbank_id uuid not null references public.songbanks(id) on delete cascade,
  device_id text not null,
  member_id uuid unique not null default gen_random_uuid(),
  stage_name text not null check (char_length(trim(stage_name)) > 0),
  role text not null check (role in ('md', 'collaborator', 'viewer')),
  can_add_songs boolean not null default false,
  can_edit_songs boolean not null default false,
  can_transpose_live boolean not null default false,
  last_seen timestamptz not null default now(),
  primary key (songbank_id, device_id)
);

create table if not exists public.songs (
  id uuid primary key default gen_random_uuid(),
  songbank_id uuid not null references public.songbanks(id) on delete cascade,
  added_by_name text not null,
  title text not null check (char_length(trim(title)) > 0),
  artist text not null default '',
  original_key text not null default 'C',
  tempo_bpm int not null default 120 check (tempo_bpm between 20 and 300),
  chordpro_content text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.setlists (
  id uuid primary key default gen_random_uuid(),
  songbank_id uuid not null references public.songbanks(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  gig_date date,
  updated_at timestamptz not null default now()
);

create table if not exists public.setlist_items (
  setlist_id uuid not null references public.setlists(id) on delete cascade,
  position int not null check (position >= 0),
  song_id uuid not null references public.songs(id) on delete cascade,
  override_key text,
  notes text,
  primary key (setlist_id, position)
);

-- ============================================================================
-- 2. INDEXES
-- ============================================================================

create index if not exists idx_songs_songbank_title
  on public.songs (songbank_id, title);

create index if not exists idx_setlists_songbank_updated
  on public.setlists (songbank_id, updated_at desc);

create index if not exists idx_songbank_devices_songbank
  on public.songbank_devices (songbank_id);

-- ============================================================================
-- 3. STRICT RLS (ZERO DIRECT ANON/AUTHENTICATED TABLE ACCESS)
-- ============================================================================

alter table public.songbanks enable row level security;
alter table public.songbank_devices enable row level security;
alter table public.songs enable row level security;
alter table public.setlists enable row level security;
alter table public.setlist_items enable row level security;

revoke all on table public.songbanks from anon, authenticated;
revoke all on table public.songbank_devices from anon, authenticated;
revoke all on table public.songs from anon, authenticated;
revoke all on table public.setlists from anon, authenticated;
revoke all on table public.setlist_items from anon, authenticated;

-- ============================================================================
-- 4. INTERNAL SANITIZATION HELPERS (PRIVATE, NOT EXECUTABLE BY ANON)
-- ============================================================================

create or replace function public._sanitize_songbank_for_role(
  p_bank public.songbanks,
  p_role text
) returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'id', p_bank.id,
    'name', p_bank.name,
    'md_master_code', case when p_role = 'md' then p_bank.md_master_code else null end,
    'collab_code', case when p_role in ('md', 'collaborator') then p_bank.collab_code else null end,
    'view_code', p_bank.view_code,
    'realtime_topic', p_bank.realtime_topic,
    'is_public_repo', p_bank.is_public_repo,
    'created_at', p_bank.created_at
  );
$$;

create or replace function public._sanitize_device(
  p_dev public.songbank_devices
) returns jsonb
language sql
immutable
as $$
  select jsonb_build_object(
    'songbank_id', p_dev.songbank_id,
    'member_id', p_dev.member_id,
    'stage_name', p_dev.stage_name,
    'role', p_dev.role,
    'can_add_songs', p_dev.can_add_songs,
    'can_edit_songs', p_dev.can_edit_songs,
    'can_transpose_live', p_dev.can_transpose_live,
    'last_seen', p_dev.last_seen
  );
$$;

revoke all on function public._sanitize_songbank_for_role(public.songbanks, text) from public, anon, authenticated;
revoke all on function public._sanitize_device(public.songbank_devices) from public, anon, authenticated;

-- ============================================================================
-- 5. PUBLIC SECURITY DEFINER RPCS
-- ============================================================================

-- RPC 1: Create Songbank (supports idempotent client UUID for offline-first creation)
create or replace function public.create_songbank(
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
  v_bank public.songbanks%rowtype;
  v_device public.songbank_devices%rowtype;
  v_clean_name text := trim(coalesce(p_name, ''));
  v_clean_stage text := trim(coalesce(p_stage_name, ''));
  v_md_code text := upper(regexp_replace(trim(coalesce(p_md_code, '')), '\s+', '', 'g'));
  v_collab_code text := upper(regexp_replace(trim(coalesce(p_collab_code, '')), '\s+', '', 'g'));
  v_view_code text := upper(regexp_replace(trim(coalesce(p_view_code, '')), '\s+', '', 'g'));
begin
  if v_clean_name = '' then
    raise exception 'Songbank name is required';
  end if;
  if v_clean_stage = '' then
    raise exception 'Stage name is required';
  end if;
  if trim(coalesce(p_device_id, '')) = '' then
    raise exception 'Device ID is required';
  end if;

  if p_id is not null then
    select * into v_bank from public.songbanks where id = p_id;
    if found then
      select * into v_device
      from public.songbank_devices
      where songbank_id = v_bank.id and device_id = p_device_id and role = 'md';

      if not found then
        raise exception 'Songbank ID already exists';
      end if;

      return jsonb_build_object(
        'songbank', public._sanitize_songbank_for_role(v_bank, 'md'),
        'device', public._sanitize_device(v_device)
      );
    end if;
  end if;

  insert into public.songbanks (
    id,
    name,
    md_master_code,
    collab_code,
    view_code,
    realtime_topic
  ) values (
    coalesce(p_id, gen_random_uuid()),
    v_clean_name,
    v_md_code,
    v_collab_code,
    v_view_code,
    coalesce(p_realtime_topic, gen_random_uuid())
  )
  returning * into v_bank;

  insert into public.songbank_devices (
    songbank_id,
    device_id,
    stage_name,
    role,
    can_add_songs,
    can_edit_songs,
    can_transpose_live
  ) values (
    v_bank.id,
    p_device_id,
    v_clean_stage,
    'md',
    true,
    true,
    true
  )
  returning * into v_device;

  return jsonb_build_object(
    'songbank', public._sanitize_songbank_for_role(v_bank, 'md'),
    'device', public._sanitize_device(v_device)
  );
end;
$$;

-- RPC 2: Join Songbank via Room Code (monotonic role upgrades + code redaction)
create or replace function public.join_songbank(
  p_code text,
  p_device_id text,
  p_stage_name text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bank public.songbanks%rowtype;
  v_device public.songbank_devices%rowtype;
  v_clean_code text := upper(regexp_replace(trim(coalesce(p_code, '')), '\s+', '', 'g'));
  v_clean_stage text := trim(coalesce(p_stage_name, ''));
  v_incoming_role text;
  v_can_add boolean := false;
  v_can_edit boolean := false;
  v_can_transpose boolean := false;
begin
  if v_clean_code = '' then
    raise exception 'Room code is required';
  end if;
  if v_clean_stage = '' then
    raise exception 'Stage name is required';
  end if;
  if trim(coalesce(p_device_id, '')) = '' then
    raise exception 'Device ID is required';
  end if;

  select * into v_bank
  from public.songbanks
  where upper(md_master_code) = v_clean_code
     or upper(collab_code) = v_clean_code
     or upper(view_code) = v_clean_code;

  if not found then
    raise exception 'Invalid room code';
  end if;

  if upper(v_bank.md_master_code) = v_clean_code then
    v_incoming_role := 'md';
    v_can_add := true;
    v_can_edit := true;
    v_can_transpose := true;
  elsif upper(v_bank.collab_code) = v_clean_code then
    v_incoming_role := 'collaborator';
    v_can_add := true;
    v_can_edit := true;
    v_can_transpose := true;
  else
    v_incoming_role := 'viewer';
  end if;

  insert into public.songbank_devices (
    songbank_id,
    device_id,
    stage_name,
    role,
    can_add_songs,
    can_edit_songs,
    can_transpose_live,
    last_seen
  ) values (
    v_bank.id,
    p_device_id,
    v_clean_stage,
    v_incoming_role,
    v_can_add,
    v_can_edit,
    v_can_transpose,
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
  returning * into v_device;

  return jsonb_build_object(
    'songbank', public._sanitize_songbank_for_role(v_bank, v_device.role),
    'device', public._sanitize_device(v_device)
  );
end;
$$;

-- RPC 3: Fetch Full Membership-Verified Songbank Snapshot
create or replace function public.get_songbank_snapshot(
  p_songbank_id uuid,
  p_device_id text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_bank public.songbanks%rowtype;
  v_my_device public.songbank_devices%rowtype;
  v_roster jsonb;
  v_songs jsonb;
  v_setlists jsonb;
begin
  select * into v_my_device
  from public.songbank_devices
  where songbank_id = p_songbank_id and device_id = p_device_id;

  if not found then
    raise exception 'Device not registered in Songbank';
  end if;

  update public.songbank_devices
  set last_seen = now()
  where songbank_id = p_songbank_id and device_id = p_device_id
  returning * into v_my_device;

  select * into v_bank
  from public.songbanks
  where id = p_songbank_id;

  if not found then
    raise exception 'Songbank not found';
  end if;

  select coalesce(
    jsonb_agg(public._sanitize_device(d) order by d.role asc, d.stage_name asc),
    '[]'::jsonb
  ) into v_roster
  from public.songbank_devices d
  where d.songbank_id = p_songbank_id;

  select coalesce(
    jsonb_agg(row_to_json(s) order by s.title asc, s.updated_at desc),
    '[]'::jsonb
  ) into v_songs
  from public.songs s
  where s.songbank_id = p_songbank_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', sl.id,
        'songbank_id', sl.songbank_id,
        'name', sl.name,
        'gig_date', sl.gig_date,
        'updated_at', sl.updated_at,
        'items', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'position', si.position,
              'song_id', si.song_id,
              'override_key', si.override_key,
              'notes', si.notes
            )
            order by si.position asc
          )
          from public.setlist_items si
          where si.setlist_id = sl.id
        ), '[]'::jsonb)
      )
      order by sl.updated_at desc
    ),
    '[]'::jsonb
  ) into v_setlists
  from public.setlists sl
  where sl.songbank_id = p_songbank_id;

  return jsonb_build_object(
    'songbank', public._sanitize_songbank_for_role(v_bank, v_my_device.role),
    'myDevice', public._sanitize_device(v_my_device),
    'roster', v_roster,
    'songs', v_songs,
    'setlists', v_setlists
  );
end;
$$;

-- RPC 4: Upsert Song (client UUID support + permission checks)
create or replace function public.upsert_song(
  p_songbank_id uuid,
  p_device_id text,
  p_song_id uuid,
  p_title text,
  p_artist text,
  p_original_key text,
  p_tempo_bpm int,
  p_chordpro_content text
) returns public.songs
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.songbank_devices%rowtype;
  v_existing public.songs%rowtype;
  v_song public.songs%rowtype;
  v_target_id uuid := coalesce(p_song_id, gen_random_uuid());
  v_clean_title text := trim(coalesce(p_title, ''));
begin
  if v_clean_title = '' then
    raise exception 'Song title is required';
  end if;

  select * into v_dev
  from public.songbank_devices
  where songbank_id = p_songbank_id and device_id = p_device_id;

  if not found then
    raise exception 'Device not registered in Songbank';
  end if;

  select * into v_existing
  from public.songs
  where id = v_target_id;

  if found then
    if v_existing.songbank_id <> p_songbank_id then
      raise exception 'Song does not belong to this Songbank';
    end if;
    if not (v_dev.role = 'md' or v_dev.can_edit_songs) then
      raise exception 'Permission denied: cannot edit songs';
    end if;
  else
    if not (v_dev.role = 'md' or v_dev.can_add_songs) then
      raise exception 'Permission denied: cannot add songs';
    end if;
  end if;

  insert into public.songs (
    id,
    songbank_id,
    added_by_name,
    title,
    artist,
    original_key,
    tempo_bpm,
    chordpro_content,
    updated_at
  ) values (
    v_target_id,
    p_songbank_id,
    v_dev.stage_name,
    v_clean_title,
    coalesce(p_artist, ''),
    coalesce(nullif(trim(p_original_key), ''), 'C'),
    greatest(20, least(300, coalesce(p_tempo_bpm, 120))),
    coalesce(p_chordpro_content, ''),
    now()
  )
  on conflict (id) do update set
    title = excluded.title,
    artist = excluded.artist,
    original_key = excluded.original_key,
    tempo_bpm = excluded.tempo_bpm,
    chordpro_content = excluded.chordpro_content,
    updated_at = now()
  returning * into v_song;

  return v_song;
end;
$$;

-- RPC 5: Delete Song
create or replace function public.delete_song(
  p_songbank_id uuid,
  p_device_id text,
  p_song_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.songbank_devices%rowtype;
begin
  select * into v_dev
  from public.songbank_devices
  where songbank_id = p_songbank_id and device_id = p_device_id;

  if not found then
    raise exception 'Device not registered in Songbank';
  end if;

  if not (v_dev.role = 'md' or v_dev.can_edit_songs) then
    raise exception 'Permission denied: cannot delete songs';
  end if;

  delete from public.songs
  where id = p_song_id and songbank_id = p_songbank_id;
end;
$$;

-- RPC 6: Upsert Setlist + Atomic Item Replacement
create or replace function public.upsert_setlist(
  p_songbank_id uuid,
  p_device_id text,
  p_setlist_id uuid,
  p_name text,
  p_gig_date date,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.songbank_devices%rowtype;
  v_existing public.setlists%rowtype;
  v_setlist public.setlists%rowtype;
  v_target_id uuid := coalesce(p_setlist_id, gen_random_uuid());
  v_clean_name text := trim(coalesce(p_name, ''));
  v_item jsonb;
  v_pos int := 0;
  v_song_id uuid;
  v_items_out jsonb;
begin
  if v_clean_name = '' then
    raise exception 'Setlist name is required';
  end if;

  select * into v_dev
  from public.songbank_devices
  where songbank_id = p_songbank_id and device_id = p_device_id;

  if not found then
    raise exception 'Device not registered in Songbank';
  end if;

  select * into v_existing
  from public.setlists
  where id = v_target_id;

  if found then
    if v_existing.songbank_id <> p_songbank_id then
      raise exception 'Setlist does not belong to this Songbank';
    end if;
    if not (v_dev.role = 'md' or v_dev.can_edit_songs) then
      raise exception 'Permission denied: cannot edit setlists';
    end if;
  else
    if not (v_dev.role = 'md' or v_dev.can_add_songs or v_dev.can_edit_songs) then
      raise exception 'Permission denied: cannot create setlists';
    end if;
  end if;

  insert into public.setlists (id, songbank_id, name, gig_date, updated_at)
  values (v_target_id, p_songbank_id, v_clean_name, p_gig_date, now())
  on conflict (id) do update set
    name = excluded.name,
    gig_date = excluded.gig_date,
    updated_at = now()
  returning * into v_setlist;

  delete from public.setlist_items where setlist_id = v_setlist.id;

  if p_items is not null and jsonb_typeof(p_items) = 'array' then
    for v_item in select * from jsonb_array_elements(p_items)
    loop
      v_song_id := (v_item->>'song_id')::uuid;
      if not exists (
        select 1 from public.songs where id = v_song_id and songbank_id = p_songbank_id
      ) then
        raise exception 'Setlist references a song not in this Songbank';
      end if;

      insert into public.setlist_items (setlist_id, position, song_id, override_key, notes)
      values (
        v_setlist.id,
        coalesce((v_item->>'position')::int, v_pos),
        v_song_id,
        nullif(trim(coalesce(v_item->>'override_key', '')), ''),
        nullif(trim(coalesce(v_item->>'notes', '')), '')
      );
      v_pos := v_pos + 1;
    end loop;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'position', si.position,
        'song_id', si.song_id,
        'override_key', si.override_key,
        'notes', si.notes
      )
      order by si.position asc
    ),
    '[]'::jsonb
  ) into v_items_out
  from public.setlist_items si
  where si.setlist_id = v_setlist.id;

  return jsonb_build_object(
    'id', v_setlist.id,
    'songbank_id', v_setlist.songbank_id,
    'name', v_setlist.name,
    'gig_date', v_setlist.gig_date,
    'updated_at', v_setlist.updated_at,
    'items', v_items_out
  );
end;
$$;

-- RPC 7: Delete Setlist
create or replace function public.delete_setlist(
  p_songbank_id uuid,
  p_device_id text,
  p_setlist_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.songbank_devices%rowtype;
begin
  select * into v_dev
  from public.songbank_devices
  where songbank_id = p_songbank_id and device_id = p_device_id;

  if not found then
    raise exception 'Device not registered in Songbank';
  end if;

  if not (v_dev.role = 'md' or v_dev.can_edit_songs) then
    raise exception 'Permission denied: cannot delete setlists';
  end if;

  delete from public.setlists
  where id = p_setlist_id and songbank_id = p_songbank_id;
end;
$$;

-- RPC 8: MD Updates Member Permissions via opaque member_id
create or replace function public.update_device_permissions(
  p_songbank_id uuid,
  p_md_device_id text,
  p_target_member_id uuid,
  p_can_add boolean,
  p_can_edit boolean,
  p_can_transpose boolean
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.songbank_devices%rowtype;
begin
  if not exists (
    select 1 from public.songbank_devices
    where songbank_id = p_songbank_id and device_id = p_md_device_id and role = 'md'
  ) then
    raise exception 'Only the Music Director can modify permissions';
  end if;

  select * into v_target
  from public.songbank_devices
  where songbank_id = p_songbank_id and member_id = p_target_member_id;

  if not found then
    raise exception 'Target member not found';
  end if;

  if v_target.role = 'md' then
    raise exception 'Cannot modify Music Director permissions';
  end if;

  update public.songbank_devices
  set
    can_add_songs = coalesce(p_can_add, false),
    can_edit_songs = coalesce(p_can_edit, false),
    can_transpose_live = coalesce(p_can_transpose, false)
  where songbank_id = p_songbank_id and member_id = p_target_member_id
  returning * into v_target;

  return public._sanitize_device(v_target);
end;
$$;

-- RPC 9: MD Removes Member Device via opaque member_id
create or replace function public.remove_device(
  p_songbank_id uuid,
  p_md_device_id text,
  p_target_member_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_target public.songbank_devices%rowtype;
begin
  if not exists (
    select 1 from public.songbank_devices
    where songbank_id = p_songbank_id and device_id = p_md_device_id and role = 'md'
  ) then
    raise exception 'Only the Music Director can remove devices';
  end if;

  select * into v_target
  from public.songbank_devices
  where songbank_id = p_songbank_id and member_id = p_target_member_id;

  if not found then
    return;
  end if;

  if v_target.role = 'md' then
    raise exception 'Cannot remove a Music Director device';
  end if;

  delete from public.songbank_devices
  where songbank_id = p_songbank_id and member_id = p_target_member_id;
end;
$$;

-- RPC 10: Keep-Alive Ping for 5-day GitHub Actions Cron
create or replace function public.keepalive_ping()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ok', true,
    'ts', now()
  );
$$;

grant execute on function public.create_songbank(uuid, text, text, text, text, text, text, uuid) to anon, authenticated;
grant execute on function public.join_songbank(text, text, text) to anon, authenticated;
grant execute on function public.get_songbank_snapshot(uuid, text) to anon, authenticated;
grant execute on function public.upsert_song(uuid, text, uuid, text, text, text, int, text) to anon, authenticated;
grant execute on function public.delete_song(uuid, text, uuid) to anon, authenticated;
grant execute on function public.upsert_setlist(uuid, text, uuid, text, date, jsonb) to anon, authenticated;
grant execute on function public.delete_setlist(uuid, text, uuid) to anon, authenticated;
grant execute on function public.update_device_permissions(uuid, text, uuid, boolean, boolean, boolean) to anon, authenticated;
grant execute on function public.remove_device(uuid, text, uuid) to anon, authenticated;
grant execute on function public.keepalive_ping() to anon, authenticated;
