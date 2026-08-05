# ScreenTime Guard

Batasi waktu kunjungan website harian Anda. Tetapkan kuota per-website (mis. Instagram 60 menit/hari), dan extension otomatis memblokir website saat kuota habis. Timer di-reset setiap hari pukul 00:00 waktu lokal.

> ⚠️ **Disclaimer:** Extension ini adalah alat self-discipline — ia tidak mencegah Anda menonaktifkan/mencopotnya secara sengaja.

## Fitur

- **Pembatasan per-Site** — tambahkan daftar website (berdasarkan domain) dan set limit harian per website secara independen.
- **Time tracking akurat** — waktu dihitung hanya saat tab website aktif **dan** window browser dalam fokus. Pause otomatis saat Anda pindah tab/aplikasi atau minimize.
- **Hard block** — saat limit habis, website di-redirect ke halaman block kustom. Tidak ada mekanisme override.
- **Reset otomatis 00:00** — timer di-reset setiap tengah malam waktu lokal.
- **Notifikasi desktop** — peringatan 5 menit sebelum limit tercapai & saat website baru di-block.
- **Banner overlay** — badge kecil di website yang di-track menampilkan sisa waktu.
- **Popup & Options** — lihat timer langsung dari toolbar, kelola website & statistik hari ini/kemarin.

## Download

Kunjungi halaman **[Releases](https://github.com/nhardiansa/Screen-Time-Guard/releases)** dan unduh versi terbaru.

Ada 2 file zip per rilis:
- `screentime-guard-<version>-chrome.zip` — untuk Chrome, Brave, Edge (dan Chromium lain)
- `screentime-guard-<version>-firefox.zip` — untuk Firefox

### Install di Chrome / Brave / Edge

1. Download `...-chrome.zip` dan extract ke sebuah folder.
2. Buka URL extension browser:
   - Chrome: `chrome://extensions`
   - Brave: `brave://extensions`
   - Edge: `edge://extensions`
3. Aktifkan **Developer mode** (toggle kanan atas).
4. Klik **Load unpacked** → pilih folder hasil extract.
5. Extension "ScreenTime Guard" muncul dan siap dipakai.

### Install di Firefox ⚠️ (temporary add-on)

1. Download `...-firefox.zip` dan extract ke sebuah folder.
2. Buka `about:debugging` → **This Firefox** → **Load Temporary Add-on**.
3. Pilih file `manifest.json` di folder hasil extract.
4. ⚠️ Karena zip tidak ditandatangani AMO (Add-ons for Firefox), add-on **hilang saat Firefox di-restart**. Untuk install permanen di Firefox, dilakukan rilis lewat AMO.

## Cara Pakai

1. Klik icon ScreenTime Guard di toolbar → popup muncul.
2. Klik **⚙ Settings** (atau klik kanan icon → Options) → buka **Tab Websites**.
3. Klik **+ Tambah**, masukkan domain (mis. `instagram.com`) dan limit dalam menit (mis. `60`) → **Simpan**.
4. Buka website tersebut — banner overlay muncul top-right menampilkan sisa waktu.
5. Saat limit habis → website di-block, muncul notifikasi "di-block".
6. Reset otomatis pukul 00:00 — website bisa dibuka lagi.

Lihat statistik pemakaian hari ini vs kemarin di **Tab Statistik** pada halaman Settings.

## Development

```bash
# Install dependencies
bun install

# Dev mode dengan hot-reload (auto-build ke .output/chrome-mv3-dev/)
bun run dev

# Dev mode Firefox
bun run dev:firefox

# Build produksi
bun run build            # Chrome MV3
bun run build:firefox    # Firefox MV2

# Test
bun run test

# Buat zip distribusi
bun run zip              # Chrome
bun run zip:firefox      # Firefox
```

### Struktur project

- `entrypoints/background.ts` — service worker: tracking waktu, enforcement block, notifikasi, reset tengah malam
- `entrypoints/content.ts` — banner overlay di website
- `entrypoints/popup/` — popup toolbar
- `entrypoints/options/` — halaman settings (websites, statistik, pengaturan)
- `entrypoints/blocked/` — halaman block kustom
- `entrypoints/styles.css` — konfigurasi Tailwind v4 + font
- `utils/` — domain normalizer, storage layer, tracker state machine
- `tests/` — unit & integration tests (Vitest)

## Release (CI/CD)

Rilis dibuat otomatis oleh **GitHub Actions** — Anda cukup push sebuah tag.

```bash
# Bump version, tag, dan push (memicu CI):
bun run release:bump 0.2.0
```

Script tersebut akan: meng-update `wxt.config.ts` + `package.json`, commit `chore: bump version to x.y.z`, membuat tag `v0.2.0`, lalu push branch & tag.

Setelah tag dipush, GitHub Actions otomatis:
1. Menjalankan `bun run test` + `bunx tsc --noEmit` (gate — jika gagal, release batal)
2. Build Chrome (MV3) & Firefox (MV2)
3. Membuat kedua zip
4. Membuat **GitHub Release** dengan zip ter-attach + changelog otomatis dari commits

Hasilnya muncul di halaman **[Releases](https://github.com/nhardiansa/Screen-Time-Guard/releases)** — user tinggal download dan install.

> Ingin versi rilis yang tidak butuh tag? Alternatifnya ubah trigger workflow menjadi `workflow_dispatch` (klik di tab Actions). Sesuai desain saat ini, rilis = push tag.

## Lisensi

Belum ditentukan.
