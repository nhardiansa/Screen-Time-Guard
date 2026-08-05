# PRD — ScreenTime Guard (Browser Extension)

## 1. Overview

ScreenTime Guard adalah extension browser cross-browser yang membatasi waktu kunjungan harian pengguna terhadap daftar website tertentu. Masalah utama yang ingin diselesaikan adalah sulitnya mengendalikan kebiasaan konsumsi konten yang berlebihan (doom-scrolling) pada platform seperti Instagram, YouTube, atau Twitter, yang sering kali menggerus produktivitas tanpa disadari.

Tujuan utama extension adalah menyediakan alat pembatas diri (self-control tool) yang **sederhana, andal, dan akurat dalam melacak waktu** — tracking tidak mudah "lolos" secara tidak sengaja (mis. saat navigasi SPA atau pindah tab). Extension tidak mencegah pengguna menonaktifkan/mencopotnya secara sengaja; ia mengandalkan komitmen self-discipline pengguna. Pengguna dapat menambahkan website apa pun ke daftar pembatasan, menetapkan kuota waktu harian per website (mis. Instagram 60 menit/hari), dan secara otomatis diblokir ketika kuota habis. Timer di-reset setiap hari pada pukul 00:00 waktu lokal perangkat.

Extension ini dirancang untuk **pengguna tunggal** (tidak ada akun, tidak ada login) — semua pengaturan disimpan lokal di browser dan/atau disinkronkan via akun browser bawaan. Target browser meliputi Chrome, Edge, Firefox, dan Safari.

## 2. Requirements

Berikut adalah persyaratan tingkat tinggi untuk pengembangan extension:

- **Kompatibilitas Cross-browser:** Extension harus berjalan di Chrome, Edge, Firefox, dan Safari menggunakan Manifest V3 (dengan adaptasi MV2 untuk Firefox bila perlu).
- **Pengguna Tunggal:** Tidak ada sistem akun atau login. Pengaturan bersifat per-device atau disinkronkan via akun browser bawaan (`storage.sync`).
- **Pembatasan per-Site:** Pengguna dapat menambahkan daftar website (berdasarkan domain) dan menetapkan limit waktu harian (dalam menit) untuk masing-masing website secara independen.
- **Time Tracking Akurat:** Waktu hanya dihitung saat tab website aktif **dan** window browser dalam fokus. Pause otomatis saat pengguna pindah tab, pindah aplikasi, atau minimize browser.
- **Enforcement Keras:** Saat limit tercapai, website di-redirect ke halaman block kustom. Tidak ada mekanisme override pada MVP.
- **Reset Harian Otomatis:** Timer di-reset setiap pukul 00:00 waktu lokal perangkat. Pengaturan jam reset tidak dapat diubah pada MVP (locked ke 00:00).
- **Historis Terbatas:** Extension menyimpan data usage hari ini dan hari kemarin saja (untuk perbandingan sederhana). Tidak ada penyimpanan jangka panjang pada MVP.
- **Notifikasi Desktop:** Peringatan muncul 5 menit sebelum limit tercapai dan saat website baru saja di-block. Notifikasi dapat di-dismiss oleh pengguna namun tracking tetap berjalan.
- **Tanpa Proteksi Anti-bypass Khusus:** Tidak ada proteksi terhadap disable/uninstall extension. Extension mengandalkan self-discipline pengguna.
- **Typography Konsisten:** Seluruh UI extension (popup, block page, options page, banner overlay) wajib menggunakan font **`Geist Mono, sans-serif`**.
- **Styling Framework:** UI extension dibangun dengan **Tailwind CSS v4** (utility-first, konfigurasi via `@theme` directive dalam `entrypoints/styles.css`).

## 3. Core Features

Fitur-fitur kunci yang harus ada dalam versi pertama (MVP):

1. **Popup Toolbar (Quick View)**
   - Tampilan ringkas saat klik icon extension di toolbar.
   - Daftar website di watchlist dengan timer berjalan: `terpakai / limit` dan sisa waktu.
   - Bar progres per-site (hijau → kuning di 80% → merah di 95%+).
   - Footer menampilkan jam reset harian (00:00).
   - Klik site → link ke Options page untuk edit limit.

2. **Options Page (Full Tab)**
   - **Tab Websites:** Tambah, edit, hapus website dari watchlist. Form input domain + limit (menit). Validasi domain (normalisasi: strip `www.`, path, query; cegah duplikat case-insensitive).
   - **Tab Statistik:** Tampilkan usage hari ini dan hari kemarin per-site, dengan indikator ⚠ untuk site yang kemarin exceed limit.
   - **Tab Pengaturan:** Toggle notifikasi aktif/non-aktif, set threshold peringatan (default 5 menit), jam reset (locked 00:00).

3. **Block Page Kustom**
   - Halaman yang ditampilkan saat website di-block.
   - Menampilkan: domain yang diblock, waktu terpakai vs limit, countdown sampai reset (jam 00:00), pesan motivasi singkat.
   - Tombol "Kembali" (`history.back()`) dan "Buka Settings" (buka options page).
   - Auto-refresh setiap 60 detik untuk update countdown reset.

4. **Content Script Banner Overlay**
   - Badge kecil fixed top-right di website yang di-track.
   - Menampilkan `MM:SS tersisa`, update tiap detik.
   - Warna teks putih dengan backdrop blur, border tipis. Kuning saat <5 menit, merah saat habis.
   - Anti-tamper: `MutationObserver` re-inject jika node dihapus (delay 500ms).
   - Hanya inject di domain yang ada di watchlist (host permission dinamis).

5. **Time Tracking Engine (Background Service Worker)**
   - Listen `tabs.onActivated`, `windows.onFocusChanged`, `idle.onStateChanged`, `tabs.onUpdated`.
   - State machine: `Idle → Active → Paused → Blocking`.
   - Akumulasi waktu per-domain aktif, persist ke storage setiap 5 detik.
   - Saat limit tercapai, redirect tab ke block page URL via `tabs.update`.
   - Alarm wake-up 1 menit untuk handle service worker suspend dan cek reset tengah malam.

6. **Notifikasi Desktop**
   - `notifications.create` 5 menit sebelum limit tercapai (warning).
   - `notifications.create` saat website baru saja di-block.
   - Notifikasi closeable oleh pengguna, tracking tidak terpengaruh.

7. **Reset Tengah Malam**
   - Bandingkan `usage:today.date` dengan tanggal lokal saat ini.
   - Jika beda: pindahkan `usage:today` → `usage:yesterday`, buat `usage:today` baru kosong, reset state tracker.

## 4. User Flow

Alur kerja pengguna saat menggunakan extension:

1. **Instalasi:** Pengguna install extension dari store (Chrome Web Store / Edge Add-ons / AMO / App Store). Setelah instalasi, popup pertama menampilkan onboarding singkat ("Tambahkan website pertama Anda").

2. **Setup Awal:** Pengguna klik icon extension → "Settings" → buka Options page → Tab Websites → klik "+ Tambah" → input domain (mis. `instagram.com`) dan limit (mis. 60 menit) → Simpan.

3. **Penggunaan Harian:**
   - Saat pengguna membuka `instagram.com` dan tab aktif + window fokus → timer mulai berjalan.
   - Banner overlay muncul top-right menampilkan sisa waktu.
   - Jika pengguna pindah tab / minimize / pindah aplikasi → timer pause.
   - Jika kembali ke tab instagram.com → timer resume.
   - Setiap 5 detik, waktu terpakai di-persist ke storage.

4. **Peringatan Limit Mendekati:**
   - Saat sisa waktu mencapai 5 menit → notifikasi desktop muncul ("Instagram: 5 menit tersisa").
   - Pengguna dapat menutup notifikasi. Timer tetap berjalan.

5. **Limit Tercapai:**
   - Saat accumulated time >= limit → `tabs.update` redirect ke block page.
   - Notifikasi desktop muncul ("Instagram di-block, reset pukul 00:00").
   - Jika pengguna mencoba buka instagram.com lagi → langsung redirect ke block page sebelum page load.

6. **Reset Harian:**
   - Pukul 00:00 waktu lokal → alarm fire → `usage:today` di-archeve ke `usage:yesterday`, `usage:today` di-reset kosong.
   - Website yang sebelumnya di-block dapat dibuka kembali.

7. **Review Statistik:** Pengguna buka Options page → Tab Statistik → lihat perbandingan hari ini vs kemarin.

## 5. Architecture

Extension menggunakan **Pendekatan Event-Driven Service Worker** — background service worker (MV3) menjadi "otak" tunggal yang mendengarkan event browser, mengelola state machine tracking, dan mengeksekusi enforcement. Content script hanya bertugas menampilkan banner overlay.

```mermaid
sequenceDiagram
    participant Tab as Active Tab (instagram.com)
    participant SW as Service Worker
    participant S as Storage (sync + local)
    participant BP as Block Page
    participant N as Notifications

    Note over Tab, SW: Pengguna buka tracked site
    Tab->>SW: tabs.onActivated + windows.onFocusChanged
    SW->>SW: tracker.start(domain="instagram.com")
    SW->>S: baca limit untuk domain
    SW->>Tab: inject content script (banner overlay)

    loop setiap 1 detik
        SW->>Tab: kirim sisa waktu via runtime.sendMessage
        Tab->>Tab: update banner "MM:SS tersisa"
    end

    loop setiap 5 detik
        SW->>S: persist accumulated seconds ke usage:today
    end

    Note over SW: Cek sisa waktu < 5 menit
    SW->>N: notifications.create("5 menit tersisa")
    N-->>Tab: notifikasi muncul (closeable)

    Note over SW: accumulated >= limit
    SW->>Tab: tabs.update → redirect ke /blocked.html?domain=instagram.com
    SW->>N: notifications.create("Instagram di-block")
    Tab->>BP: render block page (countdown reset, pesan)

    Note over SW: Pukul 00:00 waktu lokal
    SW->>SW: alarm fire (cek tiap 1 menit)
    SW->>S: archive usage:today → usage:yesterday
    SW->>S: reset usage:today kosong
    SW->>SW: reset state tracker
```

**Komponen arsitektur:**

| Komponen | File (entrypoint) | Tanggung Jawab |
|---|---|---|
| Background service worker | `entrypoints/background.ts` | Otak: event listeners, state machine, tracking, enforcement, alarm wake-up |
| Storage layer | `utils/storage.ts` | Wrapper `browser.storage` (sync untuk settings, local untuk usage). Type-safe, schema versioning |
| Time tracker state machine | `utils/tracker.ts` | State: `Idle/Active/Paused/Blocking`. Track active domain, akumulasi detik, pause/resume logic |
| Domain normalizer | `utils/domain.ts` | Normalisasi subdomain (eTLD+1), validasi input, cegah duplikat |
| Block page | `entrypoints/blocked/index.html` + `index.ts` | Halaman block kustom, countdown reset, pesan motivasi |
| Options page | `entrypoints/options/index.html` + `index.ts` | Manage watchlist, statistik, pengaturan (3 tab) |
| Popup | `entrypoints/popup/index.html` + `index.ts` | Quick view timer per-site, link ke options |
| Content script (banner) | `entrypoints/content.ts` | Overlay badge top-right, anti-tamper re-inject |
| Notifications | dalam `background.ts` | `notifications.create` untuk warning & block event |

## 6. Storage Schema

Extension menggunakan dua partition storage: `storage.sync` untuk pengaturan (mengikuti akun browser) dan `storage.local` untuk data usage & state tracker (bersifat per-device).

```mermaid
erDiagram
    settings_sync {
        string schema_version PK
        json sites
        boolean notifications_enabled
        int warning_threshold_minutes
    }
    usage_today_local {
        string date_iso PK
        json domains
    }
    usage_yesterday_local {
        string date_iso PK
        json domains
    }
    tracker_state_local {
        string active_domain
        datetime session_start
        int accumulated_since_persist
    }

    settings_sync ||--o{ usage_today_local : "governs limits"
    usage_today_local ||--o| usage_yesterday_local : "archived on reset"
    settings_sync ||--o{ tracker_state_local : "drives tracking"
```

**Detail schema:**

| Key | Storage | Struktur | Deskripsi |
|---|---|---|---|
| `settings` | sync | `{ schemaVersion: "1", sites: [{ domain: "instagram.com", limitMinutes: 60 }], notificationsEnabled: true, warningThresholdMinutes: 5 }` | Pengaturan utama: daftar website + limit, toggle notifikasi, threshold peringatan |
| `usage:today` | local | `{ date: "2026-08-05", domains: { "instagram.com": 2340, "youtube.com": 0 } }` | Usage hari ini per-domain dalam **detik**. Key `date` untuk deteksi reset |
| `usage:yesterday` | local | `{ date: "2026-08-04", domains: { "instagram.com": 3600, "youtube.com": 6300 } }` | Snapshot hari kemarin untuk perbandingan di statistik |
| `tracker:state` | local | `{ activeDomain: "instagram.com", sessionStart: 1691234567000, accumulatedSincePersist: 45 }` | State tracker untuk resume setelah service worker suspend |

**Struktur objek `sites`:**

```typescript
interface Site {
  domain: string;        // eTLD+1, mis. "instagram.com" (tanpa www/path)
  limitMinutes: number;  // kuota harian dalam menit
}

interface Settings {
  schemaVersion: "1";
  sites: Site[];
  notificationsEnabled: boolean;
  warningThresholdMinutes: number;  // default 5
}

interface Usage {
  date: string;          // ISO date lokal "YYYY-MM-DD"
  domains: Record<string, number>;  // domain → detik terpakai
}

interface TrackerState {
  activeDomain: string | null;
  sessionStart: number | null;      // timestamp ms
  accumulatedSincePersist: number;  // detik sejak persist terakhir
}
```

## 7. Design & Technical Constraints

Bagian ini mengatur batasan teknis dan panduan desain yang harus dipatuhi.

### 7.1 Technology Stack

- **Framework:** WXT (next-gen web extension framework) — file-based entrypoints, HMR, TypeScript, automated publishing, cross-browser support MV2/MV3.
- **Styling:** Tailwind CSS v4 + `@tailwindcss/vite` plugin. Font tunggal `Geist Mono, sans-serif` untuk seluruh UI.
- **Package Manager & Runner:** Bun (`bun add`, `bunx wxt@latest init`, `bun run dev`).
- **Bahasa:** TypeScript (strict mode).
- **Manifest:** MV3 untuk Chromium/Edge/Safari, MV2 fallback untuk Firefox via WXT auto-adapt.
- **Cross-browser API:** Gunakan `browser.*` namespace (WXT auto-polyfill ke `chrome.*` di Chromium).

### 7.2 Typography Rules

Seluruh UI extension wajib menggunakan font **`Geist Mono, sans-serif`** untuk konsistensi visual. Styling dibangun dengan **Tailwind CSS v4** (utility-first, konfigurasi lewat `@theme` di `entrypoints/styles.css`).

### 7.3 State Machine Tracker

State machine `tracker.ts` memiliki 4 state:

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Active: tab focused + domain in watchlist
    Active --> Paused: tab unfocus / window blur / idle > 60s
    Paused --> Active: tab refocus + same domain
    Paused --> Idle: tab navigates away
    Active --> Blocking: accumulated >= limit
    Paused --> Blocking: accumulated >= limit (saat resume cek)
    Blocking --> Idle: date rollover (00:00 lokal)
```

- **Idle:** Tidak ada tracked site aktif.
- **Active:** Tab tracked site aktif + window fokus. Akumulasi waktu berjalan.
- **Paused:** Tab unfocus / window blur / idle. Akumulasi berhenti, state dipertahankan untuk resume.
- **Blocking:** Limit tercapai. Tab di-redirect ke block page. Tidak bisa exit ke Active untuk domain yang sama sampai reset.

### 7.4 Persistensi & Wake-up Service Worker

- Setiap 5 detik saat Active: flush `accumulatedSincePersist` ke `usage:today`.
- Alarm 1 menit: wake service worker, cek reset tengah malam, cek tab aktif masih fokus.
- Saat SW suspend & resume: baca `tracker:state`. Jika `sessionStart` ada dan tab masih active+focused → lanjut akumulasi. Jika tidak → reset state ke Idle.

### 7.5 Edge Cases & Error Handling

| Kasus | Penanganan |
|---|---|
| Multi-tab tracked site terbuka bersamaan | Hanya tab active+focused dihitung. Cek via `tabs.query({active:true, currentWindow:true})` |
| Pindah tab non-tracked lalu balik | Pause → resume. Single source accumulator, tidak ada double counting |
| Service worker suspend di tengah session | `tracker:state` berisi `sessionStart`. Saat wake-up, hitung elapsed HANYA jika tab masih active+focused, jika tidak discard delta |
| Ganti timezone / DST | Reset pakai `new Date()` lokal. Bandingkan tanggal ISO lokal (`toLocaleDateString`), bukan UTC |
| Hapus site dari watchlist saat ada usage | Usage tetap di storage sampai reset, tapi tidak ditampilkan. Saat reset, dibersihkan |
| Buka tracked site saat sudah exceeded | `tabs.onUpdated` langsung redirect ke block page sebelum page load selesai |
| Subdomain (`m.instagram.com` vs `instagram.com`) | Normalisasi domain: ambil eTLD+1 via `URL()` + suffix list sederhana |
| Incognito mode | Extension tidak jalan di incognito by default. User harus enable "allow in incognito" manual. Tidak ada proteksi tambahan di MVP |
| Limit diubah saat tracking berjalan | Bandingkan accumulated vs limit baru real-time. Jika accumulated > limit baru → langsung block |
| Browser crash | Persist setiap 5 detik → max loss 5 detik. Saat startup, jika `sessionStart` ada tapi tab tidak active → reset state |
| Storage sync quota exceeded (100KB) | Fallback ke local storage untuk usage (sudah dari awal). Tampilkan warning di options page jika quota mendekati limit |
| Permission notifikasi denied | Catch error, set `notificationsEnabled=false` otomatis, tampilkan banner di options page |
| `tabs.update` gagal (race condition) | Log ke console, retry sekali. Jika masih gagal, coba lagi di event berikutnya |
| `alarms` tidak fire (browser throttling) | Fallback cek waktu via `setInterval` di popup/content script sebagai secondary check |

### 7.6 Testing Strategy

**Unit tests (Vitest):**
- `utils/tracker.ts` — state machine transitions, accumulated time calculation, pause/resume logic.
- `utils/storage.ts` — read/write, schema migration, quota fallback.
- `utils/domain.ts` — normalisasi subdomain, validasi input.

**Integration tests (WXT test / Vitest dengan browser mock):**
- `tabs.onActivated` → tracker state transition.
- Limit tercapai → `tabs.update` dipanggil dengan block URL.
- Reset tengah malam → usage ter-archeve ke yesterday.

**Manual test checklist per browser:**
1. Load extension di Chrome / Edge / Firefox / Safari.
2. Tambah `instagram.com` dengan limit 1 menit.
3. Buka `instagram.com`, biarkan tab active 1 menit → harus redirect ke block page.
4. Pindah tab di tengah menit → timer pause, balik → resume.
5. Tunggu sampai 00:00 → usage reset, `instagram.com` bisa dibuka lagi.
6. Disable extension → enable → usage tetap konsisten.

**Cross-browser smoke test matrix:**

| Browser | Target Store | Priority |
|---|---|---|
| Chrome | Chrome Web Store | P0 |
| Edge | Edge Add-ons | P0 |
| Firefox | AMO | P1 |
| Safari | App Store (Safari Extensions) | P2 |

### 7.7 Non-Goals (MVP)

Hal-hal yang **tidak** termasuk dalam MVP dan ditunda untuk versi mendatang:

- Proteksi anti-bypass (disable/uninstall prevention).
- Historical statistics > 2 hari.
- Jam reset configurable (locked 00:00).
- Global time budget lintas site.
- Password/passphrase untuk override block.
- Sync usage data lintas device (hanya settings yang sync).
- Multiple profile / multi-user.
- Cloud backup / restore.
- Analytics dashboard jangka panjang.
