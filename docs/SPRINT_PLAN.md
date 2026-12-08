# SyncChord v1 — 6-Sprint Development Tracker

This document tracks implementation progress across all 6 vertical-slice sprints on the `dev` branch.

---

## Sprint 1 — Foundation, PWA Shell, Local Offline DB & Cloudflare Setup
**Goal:** Bootable offline-capable React 19 + Tailwind + Vite PWA with Dexie.js persistence, device identity, Cloudflare Workers Static Assets config, and Vitest test harness.

- [x] **SC-101:** Project scaffold (`package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `src/index.css`) + `docs/SPRINT_PLAN.md`
- [x] **SC-102:** PWA & Workbox offline shell (`vite-plugin-pwa`, precache + SPA navigation fallback, `public/favicon.svg`, `public/pwa-192x192.png`, `public/pwa-512x512.png`)
- [x] **SC-103:** Cloudflare Workers Static Assets (`wrangler.jsonc` with `assets.directory: "./dist"` & `not_found_handling: "single-page-application"`, observability enabled), `.env.example`, and `.github/workflows/supabase-keepalive.yml`
- [x] **SC-104:** Persistent device identity (`src/lib/deviceIdentity.ts` — UUID `deviceId`, `stageName`, theme & stage prefs with safe fallback)
- [x] **SC-105:** Dexie.js schema & repository layer (`src/db/dexie.ts`, `src/db/__tests__/dexie.test.ts` with `fake-indexeddb`)

---

## Sprint 2 — Hardened Supabase Backend, Offline Sync Queue & Zero-Login Home Entry
**Goal:** Production-hardened SQL migration, graceful local-only fallback when `.env` is unset, FIFO offline mutation queue, and full Create/Join/Offline-Cache flow on `HomePage`.

- [x] **SC-201:** Hardened SQL schema & RPCs (`supabase/migrations/001_initial_schema.sql` — 5 tables, zero public `SELECT` RLS, 9 `SECURITY DEFINER` RPCs)
- [x] **SC-202:** Typed Supabase client, RPC wrappers & unambiguous room code generator (`src/lib/supabase.ts`, `src/lib/roomCodes.ts`, `src/lib/api.ts`)
- [x] **SC-203:** Background FIFO mutation queue (`src/db/syncQueue.ts`, `src/db/__tests__/syncQueue.test.ts`)
- [x] **SC-204:** Zero-login Home Page (`src/pages/HomePage.tsx`, `src/components/home/CreateSongbankModal.tsx`)
- [x] **SC-205:** Sprint 2 Vitest coverage (`src/lib/__tests__/roomCodes.test.ts`, `src/db/__tests__/syncQueue.test.ts`)

---

## Sprint 3 — Chord Engine, Dual-Mode Song Editor & Paste Auto-Import
**Goal:** Musician-grade ChordPro engine with key-aware transposition, Capo math, Nashville Numbers, pasted Chords-Over-Lyrics auto-conversion, and both Tap-to-Drop and Raw ChordPro editors.

- [x] **SC-301:** Core Chord Engine (`src/lib/chordEngine.ts` — `chordsheetjs`, sections, 12-key enharmonic transposition, Capo, Nashville Numbers, diatonic palette)
- [x] **SC-302:** Chords-Over-Lyrics paste auto-converter (`src/lib/chordEngine.ts`)
- [x] **SC-303:** Visual Tap-to-Drop Editor (`src/components/editor/TapToDropEditor.tsx`)
- [x] **SC-304:** Raw ChordPro Editor & Song Editor Page (`src/components/editor/RawChordProEditor.tsx`, `src/pages/SongEditorPage.tsx`)
- [x] **SC-305:** Comprehensive Chord Engine Vitest suite (`src/lib/__tests__/chordEngine.test.ts`)

---

## Sprint 4 — Songbank Library, Setlist Builder, Share Codes & MD Roster
**Goal:** Full Songbank management with searchable song catalog, ordered gig Setlists with per-gig key overrides, role-redacted Share Codes modal, and MD granular permission controls.

- [x] **SC-401:** Songbank Library Page (`src/pages/SongbankPage.tsx`)
- [x] **SC-402:** Gig Setlist Builder (`src/components/bank/SetlistBuilder.tsx`)
- [x] **SC-403:** Role-Redacted Share Codes Modal (`src/components/bank/ShareCodesModal.tsx`)
- [x] **SC-404:** MD Roster & Permission Modal (`src/components/bank/RosterModal.tsx`) + Vitest tests (`src/components/bank/__tests__/permissions.test.ts`)

---

## Sprint 5 — Dual-Bridge Sync Engine (Supabase Realtime + Mesh QR WebRTC + P2P Song Sync)
**Goal:** End-to-end Online, Offline Hotspot Mesh, and Mixed Relay Bridge synchronization with automatic P2P song/setlist hydration.

- [x] **SC-501:** Unified `SyncPacket` protocol & 12 KB chunker (`src/sync/types.ts`, `src/sync/chunkTransfer.ts`)
- [x] **SC-502:** SDP Compressor (`src/lib/sdpCompressor.ts` — `host` LAN + `.local` mDNS preservation, `pako` + Base64URL)
- [x] **SC-503:** Mesh-capable WebRTC DataChannel manager (`src/sync/webrtcQrTransport.ts`)
- [x] **SC-504:** Supabase Realtime Transport (`src/sync/supabaseTransport.ts`)
- [x] **SC-505:** Dual-Bridge Orchestrator (`src/sync/useDualBridgeSync.ts`)
- [x] **SC-506:** Offline QR / Copy-Paste Pairing UI & `/pair` route (`src/components/stage/OfflineQrModal.tsx`, `src/pages/PairRedirectPage.tsx`) + Vitest simulation suite (`src/sync/__tests__/`)

---

## Sprint 6 — Live Stage Performance View, Musician Polish & Production Hardening
**Goal:** Distraction-free live performance screen with local overrides (Capo, NNS, Lock View), section jumping, Screen Wake Lock, auto-scroll, and production PWA + Cloudflare verification.

- [x] **SC-601:** Chord Sheet Viewer (`src/components/stage/ChordSheetViewer.tsx`)
- [x] **SC-602:** Key Transpose & Local Override Bar (`src/components/stage/KeyTransposeBar.tsx`)
- [x] **SC-603:** Wake Lock & Smooth Auto-Scroll Hooks (`src/hooks/useWakeLock.ts`, `src/hooks/useAutoScroll.ts`)
- [x] **SC-604:** Live Stage Page (`src/pages/LiveStagePage.tsx`)
- [x] **SC-605:** Final Vitest suite (`src/components/stage/__tests__/`, `src/hooks/__tests__/`), production `npm run build`, offline PWA reload check, and Cloudflare `wrangler` validation

---

## Sprint 7 — Public-Facing Website, Legal Pages & Cookies / Storage Notice
**Goal:** Public landing page at `/` (Hero with interactive chord preview, About, How to Use, FAQ), dedicated `/privacy`, `/terms`, `/cookies` pages, interactive storage notice, and Band Workspace moved cleanly to `/app`.

- [x] **SC-701:** Storage consent state (`src/lib/storageConsent.ts`), shared `PublicLayout` (`src/components/public/PublicLayout.tsx`), and `CookieConsentBanner` (`src/components/public/CookieConsentBanner.tsx`)
- [x] **SC-702:** Public Landing Page (`src/pages/LandingPage.tsx`) & interactive chord preview (`src/components/public/InteractiveHeroPreview.tsx`)
- [x] **SC-703:** Dedicated legal & storage control pages (`src/pages/PrivacyPolicyPage.tsx`, `src/pages/TermsPage.tsx`, `src/pages/CookiesPolicyPage.tsx`)
- [x] **SC-704:** Routing updates (`src/App.tsx`), PWA `start_url: '/app'` (`vite.config.ts`), workspace back-links, and `prefers-reduced-motion` CSS polish
- [x] **SC-705:** Vitest suite (`src/components/public/__tests__/CookieConsentBanner.test.tsx`, `src/pages/__tests__/LandingAndLegal.test.tsx`) + build verification

---

## Sprint 8 — Church Data Layer, Hardened SQL Migration, Dexie v2 & Offline Sync
**Goal:** Complete additive Supabase SQL schema & RPCs, non-destructive Dexie v2 upgrade, Church room code helpers, offline FIFO sync support, local-first Church API, and Vitest coverage.

- [x] **SC-801:** Additive SQL migration (`supabase/migrations/002_church_repo.sql`) with `churches`, `church_devices`, `church_singers`, `church_songs`, `church_song_singer_keys`, and `songbanks.church_id`
- [x] **SC-802:** Non-destructive Dexie v2 schema & `purgeChurchLocal` (`src/db/dexie.ts`)
- [x] **SC-803:** Church room code helpers (`CH-`, `LEAD-`, `TEAM-`), role classifier, monotonic upgrade, redaction & Songbank role mapping (`src/lib/roomCodes.ts`)
- [x] **SC-804:** Extend `syncQueue.ts` + implement local-first `churchApi.ts` (`pullChurchSongToSongbank`, `saveSongbankSongToChurchRepo`, `transposeChordProText`)
- [x] **SC-805:** Vitest suite (`src/lib/__tests__/churchApi.test.ts` + `roomCodes.test.ts`)

---

## Sprint 9 — Church Hub UI, Singer Keys Explorer & Songbank Pull/Push Integration
**Goal:** Musician-friendly UI for creating/joining Churches, browsing master songs by Song or by Singer, logging singer keys & sung history, and pulling/pushing songs with Church Songbanks.

- [x] **SC-901:** `CreateChurchModal.tsx` + unified code join & "Your Churches" section on `/app` (`src/pages/HomePage.tsx`)
- [x] **SC-902:** `ChurchHubPage.tsx` (Master Songs, Singers directory + repertoire, Church Songbanks) & `ChurchShareCodesModal.tsx`
- [x] **SC-903:** `SingerKeyModal.tsx` (auto-creating singer input, key, capo, notes, last sung) & `ChurchSongEditorPage.tsx`
- [x] **SC-904:** `PullFromChurchModal.tsx` + Church breadcrumb, Import from Church Repo, and Save to Church Repo in `SongbankPage.tsx`
- [x] **SC-905:** Wire `/church/:churchId`, `/church/:churchId/song/new`, and `/church/:churchId/song/:songId/edit` in `src/App.tsx`
- [x] **SC-906:** Vitest UI suite (`src/pages/__tests__/ChurchHub.test.tsx`), final build verification, and push to GitHub `origin/dev`

---

## Sprint 10 — All-Cloudflare Backend Migration (Workers + D1 SQLite + Durable Objects)
**Goal:** Replace Supabase with a 100% Cloudflare free-tier backend: D1 SQLite database (`migrations/0001_initial_d1.sql`), Cloudflare Worker RPC API (`worker/rpc.ts`, `worker/index.ts`), Durable Objects WebSocket rooms (`worker/roomDurableObject.ts`), and Cloudflare frontend client/transport (`src/lib/backend.ts`, `src/sync/cloudflareWsTransport.ts`).

- [x] **SC-1001:** Configure `wrangler.jsonc` (`main`, D1 binding `DB`, Durable Object `ROOMS` with `new_sqlite_classes`, SPA `run_worker_first`), `tsconfig.worker.json`, `vite.config.ts` proxy, and remove Supabase dependency & keepalive cron
- [x] **SC-1002:** Create D1 SQLite migration (`migrations/0001_initial_d1.sql`) covering all 10 Church + Songbank tables and verify with `wrangler d1 migrations apply --local`
- [x] **SC-1003:** Implement Cloudflare Worker API (`worker/index.ts`, `worker/rpc.ts`) and WebSocket `RoomDurableObject` (`worker/roomDurableObject.ts`)
- [x] **SC-1004:** Implement `src/lib/backend.ts` and `src/sync/cloudflareWsTransport.ts`; migrate all frontend imports from Supabase
- [x] **SC-1005:** Add `worker/__tests__/rpc.test.ts` and `src/sync/__tests__/cloudflareWsTransport.test.ts`
- [x] **SC-1006:** Verify `typecheck` (frontend + worker), full Vitest suite, production PWA build, and push to `origin/dev`

---

## Sprint 11 — Song Versioning (Arrangements & Lyric Cuts) & Styled `SelectField` Component
**Goal:** Support multiple versions/arrangements of the same song across Songbanks and Church Master Song Repos, and replace all native browser `<select>` elements with a reusable accessible styled `SelectField` component.

- [x] **SC-1101:** Additive D1 SQLite migration (`migrations/0002_song_versions.sql`) + Worker RPC support (`worker/rpc.ts`, `worker/__tests__/rpc.test.ts`)
- [x] **SC-1102:** Non-destructive Dexie v3 upgrade (`src/db/dexie.ts`), offline FIFO sync (`src/db/syncQueue.ts`), local-first APIs (`src/lib/api.ts`, `src/lib/churchApi.ts`), and grouping helper (`src/lib/songGrouping.ts`)
- [x] **SC-1103:** Accessible portal-rendered `SelectField` component (`src/components/ui/SelectField.tsx`) + Vitest suite (`src/components/ui/__tests__/SelectField.test.tsx`)
- [x] **SC-1104:** Song versioning UX (`SongEditorPage`, `ChurchSongEditorPage`, grouped cards in `SongbankPage` & `ChurchHubPage`, `PullFromChurchModal`, `SetlistBuilder`, `SingerKeyModal`, and Live Stage Version Switcher in `LiveStagePage`) + migrate all `<select>` elements to `SelectField`
- [x] **SC-1105:** Full Vitest verification, local D1 migration check, production build, and push to `origin/dev`

---

## Sprint 12 — Overall UI/UX Polish & Mobile-First Optimization
**Goal:** Deliver ergonomic mobile-first stage, editor, modal, workspace, and public layouts with bottom-sheet dialogs, iOS zoom-safe inputs, loading skeletons, and thumb-reachable stage controls.

- [x] **SC-1201:** Safe-area CSS helpers (`.safe-pt`, `.safe-pb`, `.safe-mb`), `.scrollbar-none`, touch-action & overscroll containment (`src/index.css`), plus shared `ModalSheet`, `PageSkeleton`, and touch-hardened `SelectField`
- [x] **SC-1202:** Migrate all 9 modals (`CreateSongbankModal`, `CreateChurchModal`, `ShareCodesModal`, `ChurchShareCodesModal`, `RosterModal`, `SetlistBuilder`, `PullFromChurchModal`, `SingerKeyModal`, `OfflineQrModal`) + Organization Send-to-Songbank picker to responsive mobile bottom sheets
- [x] **SC-1203:** Overhaul `LiveStagePage`, `KeyTransposeBar`, and `ChordSheetViewer` with compact top header, Focus Mode toggle, thumb-friendly bottom transport bar, snap-scrolling section pills, and drawer quick filter
- [x] **SC-1204:** Mobile-first `RawChordProEditor` Write/Preview tabs, sticky bottom chord palette in `TapToDropEditor`, and sticky save headers in `SongEditorPage` & `ChurchSongEditorPage`
- [x] **SC-1205:** Mobile-first polish on `HomePage`, `SongbankPage`, `ChurchHubPage`, `PublicLayout`, `CookieConsentBanner`, `LandingPage`, `CookiesPolicyPage`, and `PairRedirectPage`, plus `ModalSheet` & `RawChordProEditor` Vitest specs

---

## Sprint 13 — Offline Resilience (`L1`–`L6`), "Sync Once" P2P & Installable App (`App-1`)
**Goal:** Eliminate solvable offline stage limitations ("Sync Once & Good to Go" P2P, `.syncchord` AirDrop/Quick Share bundles for Songbanks & Organizations, persistent storage guardrails, non-destructive conflict versioning, flaky Wi-Fi fallback, and production D1 binding fix) and turn SyncChord into an installable PWA app.

- [x] **SC-1301 (`L6`):** Point `wrangler.jsonc` `"DB"` to production D1 database ID + add `isNetworkError` cache fallback for flaky venue Wi-Fi in `backend.ts`, `api.ts`, and `churchApi.ts`
- [x] **SC-1302 (`L5`):** Non-destructive offline edit conflict auto-forking (`p_expected_updated_at`) across `worker/rpc.ts`, `syncQueue.ts`, `api.ts`, and `churchApi.ts`
- [x] **SC-1303 (`L1`):** "Sync Once & Good to Go" P2P `SyncTransferProgress` (`bridgeCore.ts`, `useDualBridgeSync.ts`, `OfflineQrModal.tsx`, `PairRedirectPage.tsx`, `LiveStagePage.tsx`)
- [x] **SC-1304 (`L2`–`L4`):** `.syncchord` compressed share/backup bundles (`offlineBundle.ts`), persistent storage + iOS Home Screen guard (`storagePersistence.ts`), and export/import/backup UX across `HomePage.tsx`, `SongbankPage.tsx`, `ChurchHubPage.tsx`, and `CookiesPolicyPage.tsx`
- [x] **SC-1305 (`App-1`):** `InstallAppPrompt`, `usePwaInstall`, stage-safe `PwaUpdateToast`, `apple-touch-icon.png`, split `any`/`maskable` icons, shortcuts, `.syncchord` `file_handlers`, and `LaunchQueueHandler`
