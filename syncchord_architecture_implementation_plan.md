# Master Architecture & Implementation Plan: SyncChord (Offline/Online Band Chord & Lyric Sync PWA)

## 1. Project Overview & Core Objectives
Build **SyncChord**, a zero-login, zero-router Progressive Web App (PWA) for live music teams. It allows a Music Director (MD) and instrumentalists to create/join **Songbanks** using simple room codes, store lyrics with synchronized chords, and broadcast live key transpositions, song switches, and section jumps across devices—working seamlessly **online**, **completely offline (via mobile hotspot + QR WebRTC)**, and in **asymmetric mixed states** (MD offline + band online, or MD online + band offline).

### Core Constraints
* **100% Free-Tier Stack:** Zero recurring infrastructure costs.
* **Zero Login / No Accounts:** Identity relies on a persistent client-generated `deviceId` (UUID in `localStorage`), a user-entered `stageName`, and 3-tier access codes (`MD Master Key`, `Collaborator Code`, `Musician View Code`).
* **Zero External Router:** Offline stage sync operates over a standard phone's built-in Wi-Fi Hotspot (with or without cellular data) using peer-to-peer WebRTC (`RTCDataChannel`) paired via compressed QR codes/deep links.
* **Future-Ready Public Repo:** Data schema includes `is_public_repo` flags so Songbanks can later be published to a global community chord directory.

---

## 2. Tech Stack & Free-Tier Infrastructure

| Layer | Technology / Service | Free-Tier Limits & Role |
| :--- | :--- | :--- |
| **Frontend Framework** | React 19 + TypeScript + Vite | Fast SPA bundle with strict TypeScript types. |
| **Styling & UI** | Tailwind CSS + Lucide Icons | High-contrast stage-readable dark/light themes, mobile-first layout. |
| **PWA & Offline Shell** | `vite-plugin-pwa` (Workbox) | Precaches all JS, CSS, HTML, and fonts so the app boots instantaneously with zero internet. |
| **Local Offline DB** | `Dexie.js` (IndexedDB) | Mirrors joined Songbanks, songs, device permissions, and queues offline song mutations. |
| **Backend & Online Sync** | Supabase (Free Tier) | 500 MB Postgres DB, 200 concurrent Realtime connections, 2M Realtime messages/mo, unlimited API requests. *(Note: Include a 5-day GitHub Actions cron ping to prevent 7-day inactivity pausing.)* |
| **Offline P2P Transport** | Native `RTCPeerConnection` + `pako` + `qrcode.react` + `html5-qrcode` | Compresses LAN-only WebRTC SDP handshakes into fast-scanning QR codes / URL deep links. |
| **Chord Parser & Engine** | `chordsheetjs` | Parses ChordPro syntax (`[G]Grace`) and transposes keys/capos locally on each client. |
| **Hosting** | Cloudflare Pages or Vercel | Free static hosting with automatic HTTPS (mandatory for Service Workers, WebRTC, and Camera API). |

---

## 3. Directory Structure

```text
src/
├── db/
│   ├── dexie.ts                 # IndexedDB schema (songbanks, songs, permissions, mutationQueue)
│   └── syncQueue.ts             # Background sync worker pushing offline edits to Supabase
├── lib/
│   ├── supabase.ts              # Supabase client initialization
│   ├── deviceIdentity.ts        # Generates/retrieves persistent deviceId & stageName
│   ├── chordEngine.ts           # ChordPro parser, key transposer, capo calculator, section extractor
│   └── sdpCompressor.ts         # Strips non-host ICE candidates + pako zlib/base64 QR compression
├── sync/
│   ├── types.ts                 # LiveRoomState, SyncPacket, PeerInfo interfaces
│   ├── supabaseTransport.ts     # Supabase Realtime Broadcast + Presence channel
│   ├── webrtcQrTransport.ts     # Serverless WebRTC DataChannel manager (Host & Joiner)
│   └── useDualBridgeSync.ts     # Unified hook orchestrating Online + Offline + Relay Bridge
├── components/
│   ├── editor/
│   │   ├── TapToDropEditor.tsx  # Visual tap-above-word chord placement editor
│   │   └── RawChordProEditor.tsx# Raw text ChordPro editor with live split preview
│   ├── stage/
│   │   ├── ChordSheetViewer.tsx # Renders transposed chords above lyrics, highlights active section
│   │   ├── KeyTransposeBar.tsx  # MD live key/capo controls + Member "Local Lock" override pill
│   │   └── OfflineQrModal.tsx   # Generates/scans Offer & Answer QR codes for hotspot pairing
│   └── bank/
│       ├── ShareCodesModal.tsx  # Displays MD Master, Collaborator, and Musician View codes + QRs
│       └── RosterModal.tsx      # MD live roster to toggle per-device permissions
├── pages/
│   ├── HomePage.tsx             # Stage Name + Enter Code + Create Songbank + Cached Offline Banks
│   ├── SongbankPage.tsx         # Song list, search, Add Song button, Share/Roster triggers
│   ├── SongEditorPage.tsx       # Dual-mode song creator/editor
│   └── LiveStagePage.tsx        # Synchronized live performance view
└── App.tsx
```

---

## 4. Database Schema & RPC Security (Supabase SQL)

Run this SQL in Supabase to establish tables and RPC functions that enforce permissions without requiring user login:

```sql
-- 1. Songbanks Table
create table songbanks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  md_master_code text unique not null,    -- e.g., "MD-8492"
  collab_code text unique not null,       -- e.g., "EDIT-3910"
  view_code text unique not null,         -- e.g., "JAM-1044"
  is_public_repo boolean default false,
  created_at timestamptz default now()
);

-- 2. Device Roster & Per-Device Granular Permissions
create table songbank_devices (
  songbank_id uuid references songbanks(id) on delete cascade,
  device_id text not null,
  stage_name text not null,
  role text not null check (role in ('md', 'collaborator', 'viewer')),
  can_add_songs boolean default false,
  can_edit_songs boolean default false,
  can_transpose_live boolean default false,
  last_seen timestamptz default now(),
  primary key (songbank_id, device_id)
);

-- 3. Songs Table (ChordPro format)
create table songs (
  id uuid primary key default gen_random_uuid(),
  songbank_id uuid references songbanks(id) on delete cascade,
  added_by_name text not null,
  title text not null,
  artist text default '',
  original_key text not null default 'C',
  tempo_bpm int default 120,
  chordpro_content text not null,
  updated_at timestamptz default now()
);

-- Enable RLS (Read allowed by songbank_id; writes routed strictly via RPCs)
alter table songbanks enable row level security;
alter table songbank_devices enable row level security;
alter table songs enable row level security;

create policy "Public read songbanks by id" on songbanks for select using (true);
create policy "Public read devices by songbank" on songbank_devices for select using (true);
create policy "Public read songs by songbank" on songs for select using (true);

-- RPC 1: Create Songbank
create or replace function create_songbank(
  p_name text,
  p_md_code text,
  p_collab_code text,
  p_view_code text,
  p_device_id text,
  p_stage_name text
) returns jsonb language plpgsql security definer as $$
declare
  v_bank songbanks%rowtype;
  v_device songbank_devices%rowtype;
begin
  insert into songbanks (name, md_master_code, collab_code, view_code)
  values (p_name, upper(trim(p_md_code)), upper(trim(p_collab_code)), upper(trim(p_view_code)))
  returning * into v_bank;

  insert into songbank_devices (songbank_id, device_id, stage_name, role, can_add_songs, can_edit_songs, can_transpose_live)
  values (v_bank.id, p_device_id, p_stage_name, 'md', true, true, true)
  returning * into v_device;

  return jsonb_build_object('songbank', row_to_json(v_bank), 'device', row_to_json(v_device));
end;
$$;

-- RPC 2: Join Songbank via Code
create or replace function join_songbank(
  p_code text,
  p_device_id text,
  p_stage_name text
) returns jsonb language plpgsql security definer as $$
declare
  v_bank songbanks%rowtype;
  v_role text;
  v_can_add boolean := false;
  v_can_edit boolean := false;
  v_can_transpose boolean := false;
  v_device songbank_devices%rowtype;
begin
  select * into v_bank from songbanks
  where upper(md_master_code) = upper(trim(p_code))
     or upper(collab_code) = upper(trim(p_code))
     or upper(view_code) = upper(trim(p_code));

  if not found then
    raise exception 'Invalid room code';
  end if;

  if upper(v_bank.md_master_code) = upper(trim(p_code)) then
    v_role := 'md';
    v_can_add := true; v_can_edit := true; v_can_transpose := true;
  elsif upper(v_bank.collab_code) = upper(trim(p_code)) then
    v_role := 'collaborator';
    v_can_add := true; v_can_edit := true; v_can_transpose := true;
  else
    v_role := 'viewer';
  end if;

  insert into songbank_devices (songbank_id, device_id, stage_name, role, can_add_songs, can_edit_songs, can_transpose_live, last_seen)
  values (v_bank.id, p_device_id, p_stage_name, v_role, v_can_add, v_can_edit, v_can_transpose, now())
  on conflict (songbank_id, device_id) do update set
    stage_name = excluded.stage_name,
    role = case when excluded.role = 'md' then 'md' else songbank_devices.role end,
    can_add_songs = case when excluded.role = 'md' then true else songbank_devices.can_add_songs end,
    can_edit_songs = case when excluded.role = 'md' then true else songbank_devices.can_edit_songs end,
    can_transpose_live = case when excluded.role = 'md' then true else songbank_devices.can_transpose_live end,
    last_seen = now()
  returning * into v_device;

  return jsonb_build_object('songbank', row_to_json(v_bank), 'device', row_to_json(v_device));
end;
$$;

-- RPC 3: Upsert Song (Verifies device permissions)
create or replace function upsert_song(
  p_songbank_id uuid,
  p_device_id text,
  p_song_id uuid,
  p_title text,
  p_artist text,
  p_original_key text,
  p_tempo_bpm int,
  p_chordpro_content text
) returns songs language plpgsql security definer as $$
declare
  v_dev songbank_devices%rowtype;
  v_song songs%rowtype;
begin
  select * into v_dev from songbank_devices
  where songbank_id = p_songbank_id and device_id = p_device_id;

  if not found then
    raise exception 'Device not registered in Songbank';
  end if;

  if p_song_id is null then
    if not v_dev.can_add_songs then raise exception 'Permission denied: cannot add songs'; end if;
    insert into songs (songbank_id, added_by_name, title, artist, original_key, tempo_bpm, chordpro_content)
    values (p_songbank_id, v_dev.stage_name, p_title, p_artist, p_original_key, p_tempo_bpm, p_chordpro_content)
    returning * into v_song;
  else
    if not v_dev.can_edit_songs then raise exception 'Permission denied: cannot edit songs'; end if;
    update songs set
      title = p_title,
      artist = p_artist,
      original_key = p_original_key,
      tempo_bpm = p_tempo_bpm,
      chordpro_content = p_chordpro_content,
      updated_at = now()
    where id = p_song_id and songbank_id = p_songbank_id
    returning * into v_song;
  end if;

  return v_song;
end;
$$;

-- RPC 4: MD Updates Member Permissions
create or replace function update_device_permissions(
  p_songbank_id uuid,
  p_md_device_id text,
  p_target_device_id text,
  p_can_add boolean,
  p_can_edit boolean,
  p_can_transpose boolean
) returns void language plpgsql security definer as $$
begin
  if not exists (
    select 1 from songbank_devices
    where songbank_id = p_songbank_id and device_id = p_md_device_id and role = 'md'
  ) then
    raise exception 'Only the Music Director can modify permissions';
  end if;

  update songbank_devices set
    can_add_songs = p_can_add,
    can_edit_songs = p_can_edit,
    can_transpose_live = p_can_transpose
  where songbank_id = p_songbank_id and device_id = p_target_device_id;
end;
$$;
```

---

## 5. Dual-Bridge Sync Architecture (Online + Offline + Mixed)

### A. Unified Sync Payload
Every transport sends identical JSON packets:
```ts
export interface LiveRoomState {
  packetId: string;          // Unique UUID for deduplication across relay loops
  songbankId: string;
  songId: string;
  targetKey: string;         // e.g., "A"
  activeSectionId: string;   // e.g., "chorus-1"
  autoScrollBpm: number;     // 0 = paused
  senderDeviceId: string;
  senderName: string;
  timestamp: number;         // Last-write-wins conflict resolution
}
```

### B. Transport Rules & Mixed-Connectivity Relay Bridge
`useDualBridgeSync.ts` maintains **two active channels** simultaneously:
1. **Cloud Transport (`Supabase Realtime`):** Subscribes to `room:${songbankId}` whenever `navigator.onLine === true`. Uses **Broadcast** (ephemeral JSON packets, zero DB writes) and **Presence** (tracks online devices).
2. **Local LAN Transport (`WebRTC DataChannel`):**
   * **SDP Optimization (`sdpCompressor.ts`):** When creating an Offer/Answer offline, wait for `iceGatheringState === 'complete'` with `iceServers: []`, strip non-host candidates (keeping only local `192.168.x.x` / `172.20.x.x` hotspot IPs), compress with `pako.deflate`, and encode as Base64URL (`https://<host>/pair?d=<payload>`).
   * **Pairing Flow:** MD opens **Offline Hotspot QR** -> displays Offer QR -> Musician scans Offer QR (via in-app scanner or phone camera deep link) -> Musician screen shows Answer QR -> MD scans Answer QR -> `RTCDataChannel` opens in <10ms.
3. **Automatic Relay Bridge (Asymmetric Mixed Mode):**
   * Whenever a device has **both** an active Supabase Realtime connection (`isOnline === true`) **and** one or more open WebRTC `RTCDataChannel` peers (`webrtcPeers.length > 0`), it automatically flags itself as a **Bridge Node**.
   * Incoming packets from WebRTC peers are checked against a seen-`packetId` LRU cache, then rebroadcast to Supabase Realtime.
   * Incoming packets from Supabase Realtime are checked against the same `packetId` cache, then forwarded to all connected WebRTC peers—allowing an offline MD on a hotspot to sync with remote/online band members through a single bridged phone without infinite message loops.

---

## 6. Step-by-Step Build Execution Order for Antigravity

Execute these 5 milestones sequentially:

1. **Milestone 1 — Project Scaffold & PWA Config:**
   * Initialize React + TypeScript + Vite + Tailwind CSS.
   * Configure `vite-plugin-pwa` with `registerType: 'autoUpdate'` and Workbox runtime caching so all routes and static assets work 100% offline.
   * Set up Dexie.js (`src/db/dexie.ts`) with tables: `songbanks`, `songs`, `myPermissions`, and `mutationQueue`.
2. **Milestone 2 — Supabase Backend & Code-Only Entry:**
   * Apply the SQL schema and RPC functions above.
   * Build `HomePage.tsx` (Stage Name input stored in `localStorage`, Create Songbank modal generating random `MD-XXXX`, `EDIT-XXXX`, `JAM-XXXX` codes, Join via Code input, and a list of locally cached Songbanks accessible offline).
3. **Milestone 3 — Songbank Library & Dual-Mode Chord Editor:**
   * Build `SongbankPage.tsx` (song list, search, `ShareCodesModal`, and `RosterModal` where the MD toggles `can_add_songs`, `can_edit_songs`, and `can_transpose_live` per device).
   * Build `TapToDropEditor.tsx` (paste plain lyrics, tap any word to insert `[Chord]` pills from a smart key-aware palette) + `RawChordProEditor.tsx` toggle + `chordsheetjs` live split preview.
   * Wire `syncQueue.ts` so songs added/edited offline save to Dexie immediately and auto-flush to `upsert_song` RPC on reconnect.
4. **Milestone 4 — Dual-Bridge Sync Engine (`useDualBridgeSync`):**
   * Implement `supabaseTransport.ts` (Broadcast + Presence).
   * Implement `sdpCompressor.ts` and `webrtcQrTransport.ts` using `pako`, `qrcode.react`, and `html5-qrcode` (including `/pair?d=...` URL deep-link handling).
   * Connect the Relay Bridge logic with `packetId` deduplication.
5. **Milestone 5 — Live Stage Performance View:**
   * Build `LiveStagePage.tsx` featuring `ChordSheetViewer.tsx` (responsive columns, high-contrast chords, clickable section-jump pills `[Verse]`, `[Chorus]`, `[Bridge]`), `KeyTransposeBar.tsx` (live key stepper for authorized devices, plus a **"Lock My View / Capo"** local override toggle for individual musicians), and smooth auto-scroll.