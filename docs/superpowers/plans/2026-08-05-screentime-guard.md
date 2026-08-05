# ScreenTime Guard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Membangun extension browser cross-browser (ScreenTime Guard) yang membatasi waktu kunjungan harian per-website dengan timer yang reset pada 00:00 waktu lokal, enforcement hard-block, dan notifikasi desktop.

**Architecture:** Pendekatan Event-Driven Service Worker — background service worker (MV3) sebagai otak tunggal yang listen event browser (`tabs`, `windows`, `idle`, `alarms`), mengelola state machine tracker, persist ke storage setiap 5 detik, dan redirect ke block page saat limit tercapai. Content script hanya menampilkan banner overlay. Storage hybrid: `storage.sync` untuk settings, `storage.local` untuk usage & tracker state.

**Tech Stack:** WXT (web extension framework), Bun (package manager & runner), TypeScript strict, Vitest + `WxtVitest` plugin + `@webext-core/fake-browser`, Manifest V3 (MV2 fallback Firefox via WXT).

## Global Constraints

- **Browser target:** Chrome, Edge, Firefox, Safari (cross-browser via WXT).
- **Manifest:** MV3 untuk Chromium/Edge/Safari, MV2 fallback untuk Firefox via WXT auto-adapt.
- **Package manager:** Bun (`bun add`, `bunx`, `bun run`). Jangan pakai npm/yarn/pnpm.
- **Bahasa:** TypeScript strict mode.
- **API namespace:** `browser.*` (WXT auto-polyfill ke `chrome.*` di Chromium).
- **Typography (UI wajib):** Font tunggal `Geist Mono, sans-serif` untuk seluruh UI extension.
- **Styling:** Tailwind CSS v4 + `@tailwindcss/vite` plugin, konfigurasi via `@theme` di `entrypoints/styles.css`. Content script banner tetap inline style (isolasi dari CSP site target).
- **Reset jam:** Locked 00:00 waktu lokal. Bandingkan tanggal ISO lokal (`toLocaleDateString`), bukan UTC.
- **Persist interval:** 5 detik saat state `Active`.
- **Alarm wake-up interval:** 1 menit.
- **Idle threshold:** 60 detik (pause tracker saat user idle).
- **Limit tercapai:** Hard block, no override. Redirect via `tabs.update` ke `/blocked.html?domain=<domain>`.
- **Notifikasi:** 5 menit sebelum limit + saat di-block. Closeable, tracking tetap jalan.
- **Historis:** Hanya `usage:today` dan `usage:yesterday`.
- **TDD:** Setiap task pure-logic (utils) wajib tulis failing test dulu → run → implement → run → commit. UI tasks pakai manual verification.
- **Commit style:** Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`, `docs:`, `refactor:`).

---

## File Structure

```
my-pomodoro/
├── docs/
│   ├── PRD.md                              # (sudah ada) PRD kanonik
│   └── superpowers/
│       ├── specs/2026-08-05-screentime-guard-design.md  # (sudah ada) spec skill
│       └── plans/2026-08-05-screentime-guard.md          # (file ini) plan
├── entrypoints/
│   ├── background.ts                       # Service worker: events, tracker, enforcement, alarm, notifications
│   ├── content.ts                          # Banner overlay, anti-tamper, messaging
│   ├── popup/
│   │   ├── index.html                      # Toolbar popup
│   │   └── main.ts                         # Timer list, progress bar, link ke options
│   ├── options/
│   │   ├── index.html                      # Options full tab (3 tab)
│   │   └── main.ts                         # CRUD sites, stats, settings toggle
│   └── blocked/
│       ├── index.html                      # Block page
│       └── main.ts                         # Countdown reset, pesan motivasi
├── utils/
│   ├── domain.ts                           # Normalisasi eTLD+1, validasi, dedup
│   ├── storage.ts                          # Wrapper WXT storage typed, schema, settings/usage/state
│   └── tracker.ts                          # State machine: Idle/Active/Paused/Blocking
├── tests/
│   ├── utils/
│   │   ├── domain.test.ts
│   │   ├── storage.test.ts
│   │   └── tracker.test.ts
│   └── background.test.ts                  # Integration: event → tracker → enforcement
├── public/
│   └── icon/                               # Icon extension (16/32/48/128 png)
├── wxt.config.ts                           # WXT config: manifest, permissions, cross-browser
├── vitest.config.ts                        # WxtVitest plugin
├── package.json                            # Scripts: dev, build, zip, test (Bun)
├── tsconfig.json
└── .gitignore
```

---

## Task 1: Project Scaffold

**Files:**
- Create: `package.json`
- Create: `wxt.config.ts`
- Create: `vitest.config.ts`
- Create: `tsconfig.json`
- Create: `.gitignore`
- Create: `public/icon/icon-16.png`, `icon-32.png`, `icon-48.png`, `icon-128.png` (placeholder)

**Interfaces:**
- Consumes: nothing
- Produces: Project yang bisa di-load sebagai extension via `bun run dev`, test runner via `bun run test`.

- [ ] **Step 1: Inisialisasi project WXT dengan Bun**

Run:
```bash
cd D:\02. Gawe\Projects\my-pomodoro
bun init -y
```
Lalu install WXT + testing deps:
```bash
bun add -D wxt @webext-core/fake-browser vitest
bunx wxt prepare
```

- [ ] **Step 2: Tulis `package.json` scripts**

`package.json` (gabung dengan hasil `bun init`, pastikan field ini ada):
```json
{
  "name": "screentime-guard",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "wxt",
    "dev:firefox": "wxt -b firefox",
    "build": "wxt build",
    "build:firefox": "wxt build -b firefox",
    "zip": "wxt zip",
    "zip:firefox": "wxt zip -b firefox",
    "test": "vitest run",
    "test:watch": "vitest",
    "postinstall": "wxt prepare"
  }
}
```

- [ ] **Step 3: Tulis `wxt.config.ts`**

```typescript
import { defineConfig } from 'wxt';

export default defineConfig({
  manifest: {
    name: 'ScreenTime Guard',
    description: 'Batasi waktu kunjungan website harian. Reset 00:00 lokal.',
    version: '0.1.0',
    permissions: [
      'storage',
      'tabs',
      'windows',
      'idle',
      'alarms',
      'notifications',
      'webNavigation',
    ],
    host_permissions: ['<all_urls>'],
    icons: {
      '16': 'icon/icon-16.png',
      '32': 'icon/icon-32.png',
      '48': 'icon/icon-48.png',
      '128': 'icon/icon-128.png',
    },
  },
});
```

- [ ] **Step 4: Tulis `vitest.config.ts`**

```typescript
import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
```

- [ ] **Step 5: Tulis `tsconfig.json`**

```json
{
  "extends": "./.wxt/tsconfig.json",
  "compilerOptions": {
    "strict": true,
    "types": ["wxt/client", "vitest/globals"]
  }
}
```

- [ ] **Step 6: Tulis `.gitignore`**

```
node_modules/
.wxt/
.output/
dist/
*.log
.DS_Store
```

- [ ] **Step 7: Buat icon placeholder**

Run (generate 4 png placeholder via PowerShell, atau salin icon sederhana):
```bash
bunx wxt prepare
```
Pastikan folder `public/icon/` berisi `icon-16.png`, `icon-32.png`, `icon-48.png`, `icon-128.png` (boleh placeholder solid color). Jika belum ada, buat file kosong dulu agar build tidak error.

- [ ] **Step 8: Verifikasi dev server load extension**

Run:
```bash
bun run dev
```
Expected: WXT dev server jalan, build extension ke `.output/chrome-mv3-dev/`, tidak ada error. Load extension di Chrome via `chrome://extensions` (developer mode → load unpacked → `.output/chrome-mv3-dev`). Extension muncul dengan icon ScreenTime Guard. Hentikan dev server (Ctrl+C).

- [ ] **Step 9: Verifikasi test runner**

Run:
```bash
bun run test
```
Expected: Vitest jalan, "No test files found" (karena belum ada test). Tidak error konfigurasi.

- [ ] **Step 10: Commit**

```bash
git add package.json wxt.config.ts vitest.config.ts tsconfig.json .gitignore public/icon/
git commit -m "chore: scaffold WXT project with Bun, Vitest, TypeScript"
```

---

## Task 2: Domain Normalizer

**Files:**
- Create: `utils/domain.ts`
- Test: `tests/utils/domain.test.ts`

**Interfaces:**
- Consumes: nothing
- Produces:
  - `normalizeDomain(input: string): string` — normalisasi input ke eTLD+1 (mis. `https://m.instagram.com/foo` → `instagram.com`). Strip scheme, `www.`, subdomain, path, query, fragment. Lowercase.
  - `isValidDomain(input: string): boolean` — validasi string adalah domain valid (ada TLD, hanya karakter valid).
  - `isDuplicate(domain: string, sites: { domain: string }[]): boolean` — cek case-insensitive duplikat.

- [ ] **Step 1: Write failing test**

`tests/utils/domain.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { normalizeDomain, isValidDomain, isDuplicate } from '../../utils/domain';

describe('normalizeDomain', () => {
  it('strips https scheme + www + path + query', () => {
    expect(normalizeDomain('https://www.instagram.com/feed?ref=home')).toBe('instagram.com');
  });

  it('strips subdomain m.', () => {
    expect(normalizeDomain('https://m.instagram.com/')).toBe('instagram.com');
  });

  it('lowercases', () => {
    expect(normalizeDomain('HTTPS://INSTAGRAM.COM')).toBe('instagram.com');
  });

  it('handles bare domain input', () => {
    expect(normalizeDomain('instagram.com')).toBe('instagram.com');
  });

  it('handles co.uk eTLD+1', () => {
    expect(normalizeDomain('https://blog.example.co.uk/post')).toBe('example.co.uk');
  });

  it('returns empty string for invalid input', () => {
    expect(normalizeDomain('')).toBe('');
    expect(normalizeDomain('not a url')).toBe('');
  });
});

describe('isValidDomain', () => {
  it('true for valid domain', () => {
    expect(isValidDomain('instagram.com')).toBe(true);
  });
  it('false for string without dot', () => {
    expect(isValidDomain('localhost')).toBe(false);
  });
  it('false for empty', () => {
    expect(isValidDomain('')).toBe(false);
  });
});

describe('isDuplicate', () => {
  it('detects case-insensitive dup', () => {
    const sites = [{ domain: 'Instagram.com' }];
    expect(isDuplicate('instagram.com', sites)).toBe(true);
  });
  it('false when not in list', () => {
    const sites = [{ domain: 'youtube.com' }];
    expect(isDuplicate('instagram.com', sites)).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test tests/utils/domain.test.ts`
Expected: FAIL — "Cannot find module '../../utils/domain'".

- [ ] **Step 3: Write minimal implementation**

`utils/domain.ts`:
```typescript
const PUBLIC_SUFFIXES_TWO_PART = new Set([
  'co.uk', 'co.jp', 'com.au', 'co.nz', 'co.in', 'co.kr', 'com.br', 'com.cn',
]);

export function normalizeDomain(input: string): string {
  if (!input || typeof input !== 'string') return '';
  let raw = input.trim();
  if (!raw) return '';
  if (!/^https?:\/\//i.test(raw)) raw = 'https://' + raw;
  try {
    const url = new URL(raw);
    let host = url.hostname.toLowerCase();
    if (host.startsWith('www.')) host = host.slice(4);
    return extractEtldPlusOne(host);
  } catch {
    return '';
  }
}

function extractEtldPlusOne(host: string): string {
  const parts = host.split('.');
  if (parts.length < 2) return '';
  if (parts.length >= 3) {
    const lastTwo = parts.slice(-2).join('.');
    if (PUBLIC_SUFFIXES_TWO_PART.has(lastTwo)) {
      if (parts.length < 3) return '';
      return parts.slice(-3).join('.');
    }
  }
  return parts.slice(-2).join('.');
}

export function isValidDomain(input: string): boolean {
  if (!input) return false;
  const normalized = normalizeDomain(input);
  if (!normalized) return false;
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(normalized);
}

export function isDuplicate(domain: string, sites: { domain: string }[]): boolean {
  const target = normalizeDomain(domain).toLowerCase();
  return sites.some((s) => s.domain.toLowerCase() === target);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun run test tests/utils/domain.test.ts`
Expected: PASS — all tests green.

- [ ] **Step 5: Commit**

```bash
git add utils/domain.ts tests/utils/domain.test.ts
git commit -m "feat: add domain normalizer (eTLD+1, validation, dedup)"
```

---

## Task 3: Storage Layer

**Files:**
- Create: `utils/storage.ts`
- Test: `tests/utils/storage.test.ts`

**Interfaces:**
- Consumes: `storage` dari `#imports` (WXT), types dari PRD section 6.
- Produces:
  - Types: `Site`, `Settings`, `Usage`, `TrackerState` (sesuai PRD section 6).
  - `settingsItem: WxtStorageItem<Settings>` — typed item untuk `sync:settings`.
  - `usageTodayItem: WxtStorageItem<Usage | null>` — `local:usage:today`.
  - `usageYesterdayItem: WxtStorageItem<Usage | null>` — `local:usage:yesterday`.
  - `trackerStateItem: WxtStorageItem<TrackerState>` — `local:tracker:state`.
  - `defaultSettings: Settings` — nilai default settings.
  - `emptyUsageForToday(): Usage` — Usage kosong dengan date hari ini (lokal).
  - `localDateIso(): string` — tanggal lokal "YYYY-MM-DD".

- [ ] **Step 1: Write failing test**

`tests/utils/storage.test.ts`:
```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storage } from '#imports';
import {
  settingsItem,
  usageTodayItem,
  trackerStateItem,
  defaultSettings,
  emptyUsageForToday,
  localDateIso,
} from '../../utils/storage';

describe('storage items', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('settingsItem returns defaultSettings when empty', async () => {
    const value = await settingsItem.getValue();
    expect(value).toEqual(defaultSettings);
  });

  it('settingsItem can be written and read', async () => {
    const next = { ...defaultSettings, sites: [{ domain: 'instagram.com', limitMinutes: 60 }] };
    await settingsItem.setValue(next);
    expect(await settingsItem.getValue()).toEqual(next);
  });

  it('usageTodayItem null by default', async () => {
    expect(await usageTodayItem.getValue()).toBeNull();
  });

  it('trackerStateItem default has null activeDomain', async () => {
    const state = await trackerStateItem.getValue();
    expect(state.activeDomain).toBeNull();
    expect(state.sessionStart).toBeNull();
    expect(state.accumulatedSincePersist).toBe(0);
  });

  it('localDateIso returns YYYY-MM-DD lokal', () => {
    const iso = localDateIso();
    expect(/^\d{4}-\d{2}-\d{2}$/.test(iso)).toBe(true);
  });

  it('emptyUsageForToday has today date and empty domains', () => {
    const usage = emptyUsageForToday();
    expect(usage.date).toBe(localDateIso());
    expect(usage.domains).toEqual({});
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test tests/utils/storage.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`utils/storage.ts`:
```typescript
import { storage } from '#imports';

export interface Site {
  domain: string;
  limitMinutes: number;
}

export interface Settings {
  schemaVersion: '1';
  sites: Site[];
  notificationsEnabled: boolean;
  warningThresholdMinutes: number;
}

export interface Usage {
  date: string;
  domains: Record<string, number>;
}

export interface TrackerState {
  activeDomain: string | null;
  sessionStart: number | null;
  accumulatedSincePersist: number;
}

export const defaultSettings: Settings = {
  schemaVersion: '1',
  sites: [],
  notificationsEnabled: true,
  warningThresholdMinutes: 5,
};

export const settingsItem = storage.defineItem<Settings>('sync:settings', {
  defaultValue: defaultSettings,
});

export const usageTodayItem = storage.defineItem<Usage | null>('local:usage:today', {
  defaultValue: null,
});

export const usageYesterdayItem = storage.defineItem<Usage | null>('local:usage:yesterday', {
  defaultValue: null,
});

export const trackerStateItem = storage.defineItem<TrackerState>('local:tracker:state', {
  defaultValue: {
    activeDomain: null,
    sessionStart: null,
    accumulatedSincePersist: 0,
  },
});

export function localDateIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function emptyUsageForToday(): Usage {
  return { date: localDateIso(), domains: {} };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun run test tests/utils/storage.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add utils/storage.ts tests/utils/storage.test.ts
git commit -m "feat: add typed storage layer (settings, usage, tracker state)"
```

---

## Task 4: Tracker State Machine

**Files:**
- Create: `utils/tracker.ts`
- Test: `tests/utils/tracker.test.ts`

**Interfaces:**
- Consumes: `Site`, `Usage`, `TrackerState` dari `utils/storage.ts`; `normalizeDomain` dari `utils/domain.ts`.
- Produces:
  - Type `TrackerStatus = 'idle' | 'active' | 'paused' | 'blocking'`.
  - `class Tracker` — state machine dengan methods:
    - `constructor(limitResolver: (domain: string) => number | null)` — inject fungsi untuk ambil limit domain (detik). Return null jika domain tidak di-watchlist.
    - `getState(): TrackerState` — snapshot state saat ini.
    - `onTabActivated(domain: string | null): void` — dipanggil saat tab active+focused. domain=null artinya non-tracked. Transition ke Active/Paused/Blocking sesuai aturan.
    - `onTabDeactivated(): void` — dipanggil saat tab unfocus / window blur / idle. Transition ke Paused (jika sebelumnya Active) atau tetap Idle.
    - `tick(): { accumulated: number; status: TrackerStatus; domain: string | null }` — dipanggil setiap 1 detik saat Active. Akumulasi `accumulatedSincePersist`. Cek limit tercapai → transition ke Blocking. Return info terbaru.
    - `flush(): { domain: string; seconds: number } | null` — return delta detik yang perlu di-persist ke usage, reset `accumulatedSincePersist` ke 0. Return null jika tidak ada active session.
    - `reset(): void` — reset state ke Idle (dipanggil saat tengah malam).
    - `hydrate(state: TrackerState): void` — restore state dari storage saat SW resume.

- [ ] **Step 1: Write failing test**

`tests/utils/tracker.test.ts`:
```typescript
import { describe, it, expect } from 'vitest';
import { Tracker } from '../../utils/tracker';

describe('Tracker state machine', () => {
  it('starts idle', () => {
    const t = new Tracker(() => 60);
    expect(t.getState().activeDomain).toBeNull();
  });

  it('onTabActivated tracked domain → active, start session', () => {
    const t = new Tracker(() => 60);
    t.onTabActivated('instagram.com');
    expect(t.getState().activeDomain).toBe('instagram.com');
    expect(t.getState().sessionStart).not.toBeNull();
  });

  it('onTabActivated non-tracked (null) → idle, no session', () => {
    const t = new Tracker(() => 60);
    t.onTabActivated('instagram.com');
    t.onTabActivated(null);
    expect(t.getState().activeDomain).toBeNull();
    expect(t.getState().sessionStart).toBeNull();
  });

  it('onTabDeactivated from active → paused, session retained', () => {
    const t = new Tracker(() => 60);
    t.onTabActivated('instagram.com');
    t.onTabDeactivated();
    expect(t.getState().activeDomain).toBe('instagram.com');
    expect(t.getState().sessionStart).not.toBeNull();
  });

  it('tick accumulates seconds', () => {
    const t = new Tracker(() => 60);
    t.onTabActivated('instagram.com');
    t.tick();
    t.tick();
    t.tick();
    expect(t.getState().accumulatedSincePersist).toBe(3);
  });

  it('tick transitions to blocking when limit reached', () => {
    const t = new Tracker(() => 2);
    t.onTabActivated('instagram.com');
    t.tick();
    t.tick();
    const result = t.tick();
    expect(result.status).toBe('blocking');
  });

  it('tick not called when paused (no accumulation)', () => {
    const t = new Tracker(() => 60);
    t.onTabActivated('instagram.com');
    t.tick();
    t.onTabDeactivated();
    const acc = t.getState().accumulatedSincePersist;
    expect(acc).toBe(1);
  });

  it('flush returns delta and resets accumulator', () => {
    const t = new Tracker(() => 60);
    t.onTabActivated('instagram.com');
    t.tick();
    t.tick();
    const delta = t.flush();
    expect(delta).toEqual({ domain: 'instagram.com', seconds: 2 });
    expect(t.getState().accumulatedSincePersist).toBe(0);
  });

  it('flush null when idle', () => {
    const t = new Tracker(() => 60);
    expect(t.flush()).toBeNull();
  });

  it('reset → idle', () => {
    const t = new Tracker(() => 60);
    t.onTabActivated('instagram.com');
    t.tick();
    t.reset();
    expect(t.getState().activeDomain).toBeNull();
    expect(t.getState().sessionStart).toBeNull();
    expect(t.getState().accumulatedSincePersist).toBe(0);
  });

  it('hydrate restores state', () => {
    const t = new Tracker(() => 60);
    t.hydrate({ activeDomain: 'instagram.com', sessionStart: 1000, accumulatedSincePersist: 5 });
    expect(t.getState()).toEqual({ activeDomain: 'instagram.com', sessionStart: 1000, accumulatedSincePersist: 5 });
  });

  it('onTabActivated same domain while blocking stays blocking', () => {
    const t = new Tracker(() => 1);
    t.onTabActivated('instagram.com');
    t.tick();
    expect(t.tick().status).toBe('blocking');
    t.onTabDeactivated();
    t.onTabActivated('instagram.com');
    expect(t.tick().status).toBe('blocking');
  });

  it('onTabActivated different domain while blocking → new active', () => {
    const t = new Tracker(() => 1);
    t.onTabActivated('instagram.com');
    t.tick();
    t.tick();
    t.onTabActivated('youtube.com');
    expect(t.getState().activeDomain).toBe('youtube.com');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test tests/utils/tracker.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Write minimal implementation**

`utils/tracker.ts`:
```typescript
import type { TrackerState } from './storage';

export type TrackerStatus = 'idle' | 'active' | 'paused' | 'blocking';

export class Tracker {
  private state: TrackerState = {
    activeDomain: null,
    sessionStart: null,
    accumulatedSincePersist: 0,
  };
  private status: TrackerStatus = 'idle';
  private limitResolver: (domain: string) => number | null;
  private blockedDomain: string | null = null;

  constructor(limitResolver: (domain: string) => number | null) {
    this.limitResolver = limitResolver;
  }

  getState(): TrackerState {
    return { ...this.state };
  }

  getStatus(): TrackerStatus {
    return this.status;
  }

  onTabActivated(domain: string | null): void {
    if (domain === null) {
      if (this.status === 'active') this.status = 'paused';
      else if (this.status === 'idle') {
        this.state.activeDomain = null;
        this.state.sessionStart = null;
      }
      return;
    }
    if (this.blockedDomain === domain) {
      this.status = 'blocking';
      this.state.activeDomain = domain;
      return;
    }
    const limit = this.limitResolver(domain);
    if (limit === null) {
      this.status = 'idle';
      this.state.activeDomain = null;
      this.state.sessionStart = null;
      return;
    }
    this.state.activeDomain = domain;
    this.state.sessionStart = Date.now();
    this.status = 'active';
  }

  onTabDeactivated(): void {
    if (this.status === 'active') this.status = 'paused';
  }

  tick(): { accumulated: number; status: TrackerStatus; domain: string | null } {
    if (this.status !== 'active') {
      return { accumulated: this.state.accumulatedSincePersist, status: this.status, domain: this.state.activeDomain };
    }
    this.state.accumulatedSincePersist += 1;
    const domain = this.state.activeDomain;
    if (domain !== null) {
      const limit = this.limitResolver(domain);
      if (limit !== null && this.getAccumulatedTotal(domain) >= limit) {
        this.status = 'blocking';
        this.blockedDomain = domain;
      }
    }
    return { accumulated: this.state.accumulatedSincePersist, status: this.status, domain: this.state.activeDomain };
  }

  private getAccumulatedTotal(domain: string): number {
    return this.state.accumulatedSincePersist + this.getStoredSeconds(domain);
  }

  private storedSeconds: Record<string, number> = {};

  setStoredSeconds(domain: string, seconds: number): void {
    this.storedSeconds[domain] = seconds;
  }

  private getStoredSeconds(domain: string): number {
    return this.storedSeconds[domain] ?? 0;
  }

  flush(): { domain: string; seconds: number } | null {
    if (this.state.activeDomain === null || this.state.accumulatedSincePersist === 0) {
      return null;
    }
    const delta = { domain: this.state.activeDomain, seconds: this.state.accumulatedSincePersist };
    this.state.accumulatedSincePersist = 0;
    return delta;
  }

  reset(): void {
    this.state = { activeDomain: null, sessionStart: null, accumulatedSincePersist: 0 };
    this.status = 'idle';
    this.blockedDomain = null;
    this.storedSeconds = {};
  }

  hydrate(state: TrackerState): void {
    this.state = { ...state };
    this.status = state.activeDomain !== null ? 'paused' : 'idle';
  }

  clearBlock(domain: string): void {
    if (this.blockedDomain === domain) this.blockedDomain = null;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun run test tests/utils/tracker.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add utils/tracker.ts tests/utils/tracker.test.ts
git commit -m "feat: add tracker state machine (Idle/Active/Paused/Blocking)"
```

---

## Task 5: Background Service Worker

**Files:**
- Create: `entrypoints/background.ts`
- Test: `tests/background.test.ts`

**Interfaces:**
- Consumes: `Tracker` dari `utils/tracker.ts`, storage items dari `utils/storage.ts`, `normalizeDomain` dari `utils/domain.ts`.
- Produces: Service worker yang:
  - Listen `tabs.onActivated`, `windows.onFocusChanged`, `idle.onStateChanged`, `tabs.onUpdated`, `alarms.onAlarm`.
  - Saat tab active+focused di tracked domain → `tracker.onTabActivated(domain)`.
  - Saat unfocus/blur/idle>60s → `tracker.onTabDeactivated()`.
  - Setiap 1 detik (via `setInterval` saat active, atau alarm) → `tracker.tick()`. Jika status `blocking` → redirect tab ke block page.
  - Setiap 5 detik → `tracker.flush()` → tulis delta ke `usage:today.domains[domain]`.
  - Alarm 1 menit: cek reset tengah malam (banding `usage:today.date` vs `localDateIso()`), archeve ke yesterday, reset tracker.
  - Notifikasi: saat sisa waktu ≤ threshold → `notifications.create`. Saat blocking → `notifications.create`.
  - Messaging: handle `runtime.onMessage` dari content script (request sisa waktu) → reply `{ remainingSeconds, limitSeconds }`.

- [ ] **Step 1: Write failing integration test**

`tests/background.test.ts`:
```typescript
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storage } from '#imports';
import { settingsItem, usageTodayItem, emptyUsageForToday } from '../utils/storage';

describe('background enforcement', () => {
  beforeEach(() => {
    fakeBrowser.reset();
  });

  it('redirects to block page when limit reached', async () => {
    await settingsItem.setValue({
      schemaVersion: '1',
      sites: [{ domain: 'instagram.com', limitMinutes: 1 }],
      notificationsEnabled: false,
      warningThresholdMinutes: 5,
    });
    const usage = emptyUsageForToday();
    usage.domains['instagram.com'] = 60;
    await usageTodayItem.setValue(usage);

    const { handleTabUpdate } = await import('../entrypoints/background');
    const redirectSpy = vi.spyOn(fakeBrowser.tabs, 'update');
    await handleTabUpdate({ url: 'https://instagram.com/', id: 1 } as any);
    expect(redirectSpy).toHaveBeenCalledWith(1, { url: expect.stringContaining('blocked.html') });
  });

  it('does not redirect when under limit', async () => {
    await settingsItem.setValue({
      schemaVersion: '1',
      sites: [{ domain: 'instagram.com', limitMinutes: 60 }],
      notificationsEnabled: false,
      warningThresholdMinutes: 5,
    });
    const usage = emptyUsageForToday();
    usage.domains['instagram.com'] = 10;
    await usageTodayItem.setValue(usage);

    const { handleTabUpdate } = await import('../entrypoints/background');
    const redirectSpy = vi.spyOn(fakeBrowser.tabs, 'update');
    await handleTabUpdate({ url: 'https://instagram.com/', id: 1 } as any);
    expect(redirectSpy).not.toHaveBeenCalled();
  });

  it('resets usage at midnight rollover', async () => {
    const yesterday = { date: '2020-01-01', domains: { 'instagram.com': 3600 } };
    await usageTodayItem.setValue(yesterday as any);
    const { checkReset } = await import('../entrypoints/background');
    await checkReset();
    const today = await usageTodayItem.getValue();
    expect(today?.date).not.toBe('2020-01-01');
    expect(today?.domains).toEqual({});
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `bun run test tests/background.test.ts`
Expected: FAIL — module not found / exports not exist.

- [ ] **Step 3: Write minimal implementation**

`entrypoints/background.ts`:
```typescript
import { defineBackground } from '#imports';
import { storage } from '#imports';
import {
  settingsItem,
  usageTodayItem,
  usageYesterdayItem,
  trackerStateItem,
  emptyUsageForToday,
  localDateIso,
  type Settings,
  type Usage,
} from '../utils/storage';
import { Tracker } from '../utils/tracker';
import { normalizeDomain } from '../utils/domain';

const BLOCK_PAGE_URL = (domain: string) =>
  browser.runtime.getURL(`/blocked.html?domain=${encodeURIComponent(domain)}`);

let settings: Settings | null = null;
let tracker: Tracker | null = null;

async function loadSettings(): Promise<Settings> {
  if (settings === null) settings = await settingsItem.getValue();
  return settings;
}

function limitResolver(domain: string): number | null {
  if (!settings) return null;
  const site = settings.sites.find((s) => s.domain === domain);
  return site ? site.limitMinutes * 60 : null;
}

async function initTracker(): Promise<Tracker> {
  if (tracker) return tracker;
  const s = await loadSettings();
  tracker = new Tracker(limitResolver);
  const state = await trackerStateItem.getValue();
  tracker.hydrate(state);
  const usage = await usageTodayItem.getValue();
  if (usage) {
    for (const [dom, sec] of Object.entries(usage.domains)) {
      tracker.setStoredSeconds(dom, sec);
    }
  }
  return tracker;
}

export async function handleTabUpdate(tab: { id?: number; url?: string }): Promise<void> {
  if (!tab.url || tab.id === undefined) return;
  const domain = normalizeDomain(tab.url);
  if (!domain) return;
  const s = await loadSettings();
  if (!s.sites.some((site) => site.domain === domain)) return;
  const usage = await usageTodayItem.getValue();
  const used = usage?.domains[domain] ?? 0;
  const limit = limitResolver(domain);
  if (limit !== null && used >= limit) {
    await browser.tabs.update(tab.id, { url: BLOCK_PAGE_URL(domain) });
  }
}

export async function checkReset(): Promise<void> {
  const today = await usageTodayItem.getValue();
  if (today === null) {
    await usageTodayItem.setValue(emptyUsageForToday());
    return;
  }
  if (today.date !== localDateIso()) {
    await usageYesterdayItem.setValue(today);
    await usageTodayItem.setValue(emptyUsageForToday());
    tracker?.reset();
  }
}

async function persistTick(): Promise<void> {
  if (!tracker) return;
  const delta = tracker.flush();
  if (!delta) return;
  const usage = await usageTodayItem.getValue();
  const next: Usage = usage ?? emptyUsageForToday();
  next.domains[delta.domain] = (next.domains[delta.domain] ?? 0) + delta.seconds;
  await usageTodayItem.setValue(next);
  tracker.setStoredSeconds(delta.domain, next.domains[delta.domain]);
}

async function maybeNotify(domain: string): Promise<void> {
  const s = await loadSettings();
  if (!s.notificationsEnabled) return;
  const usage = await usageTodayItem.getValue();
  const used = usage?.domains[domain] ?? 0;
  const limit = limitResolver(domain);
  if (limit === null) return;
  const remaining = limit - used;
  const threshold = s.warningThresholdMinutes * 60;
  if (remaining > 0 && remaining <= threshold) {
    await browser.notifications.create({
      type: 'basic',
      iconUrl: browser.runtime.getURL('/icon/icon-48.png'),
      title: 'ScreenTime Guard',
      message: `${domain}: ${Math.ceil(remaining / 60)} menit tersisa`,
    });
  }
}

let tickInterval: ReturnType<typeof setInterval> | null = null;
let persistInterval: ReturnType<typeof setInterval> | null = null;

async function startIntervals(): Promise<void> {
  if (tickInterval) return;
  tickInterval = setInterval(async () => {
    if (!tracker) return;
    const result = tracker.tick();
    if (result.domain && result.status === 'active') {
      await maybeNotify(result.domain);
    }
    if (result.status === 'blocking' && result.domain) {
      const tabs = await browser.tabs.query({ active: true, currentWindow: true });
      for (const tab of tabs) {
        if (tab.id !== undefined) {
          await browser.tabs.update(tab.id, { url: BLOCK_PAGE_URL(result.domain) });
        }
      }
    }
  }, 1000);
  persistInterval = setInterval(() => {
    void persistTick();
  }, 5000);
}

async function handleActivation(): Promise<void> {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const t = await initTracker();
  if (!tab || !tab.url) {
    t.onTabActivated(null);
    return;
  }
  const domain = normalizeDomain(tab.url);
  const s = await loadSettings();
  if (domain && s.sites.some((site) => site.domain === domain)) {
    t.onTabActivated(domain);
  } else {
    t.onTabActivated(null);
  }
  await startIntervals();
}

export default defineBackground(() => {
  browser.tabs.onActivated.addListener(() => { void handleActivation(); });
  browser.tabs.onUpdated.addListener((_id, _info, tab) => { void handleTabUpdate(tab); });
  browser.windows.onFocusChanged.addListener(() => { void handleActivation(); });
  browser.idle.onStateChanged.addListener((newState) => {
    if (newState === 'active') void handleActivation();
    else tracker?.onTabDeactivated();
  });
  browser.alarms.create('wakeup', { periodInMinutes: 1 });
  browser.alarms.onAlarm.addListener(() => {
    void checkReset();
    void handleActivation();
  });
  browser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'getRemaining') {
      (async () => {
        const s = await loadSettings();
        const usage = await usageTodayItem.getValue();
        const domain = msg.domain as string;
        const limit = limitResolver(domain);
        const used = usage?.domains[domain] ?? 0;
        sendResponse({ remainingSeconds: limit !== null ? limit - used : null, limitSeconds: limit });
      })();
      return true;
    }
  });
  void checkReset();
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `bun run test tests/background.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add entrypoints/background.ts tests/background.test.ts
git commit -m "feat: add background service worker (events, tracker, enforcement, alarm, messaging)"
```

---

## Task 6: Block Page

**Files:**
- Create: `entrypoints/blocked/index.html`
- Create: `entrypoints/blocked/main.ts`

**Interfaces:**
- Consumes: query param `?domain=<domain>` dari URL.
- Produces: Halaman block yang menampilkan domain, waktu terpakai vs limit (dari background via `runtime.sendMessage`), countdown ke 00:00, tombol Kembali & Buka Settings.

- [ ] **Step 1: Tulis HTML**

`entrypoints/blocked/index.html`:
```html
<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Blocked — ScreenTime Guard</title>
    <style>
      :root { --sans: 'Geist Mono', ui-monospace, monospace; --serif: serif; --mono: 'JetBrains Mono', monospace; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: var(--sans); background: #fafafa; color: #111; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 2rem; }
      .card { text-align: center; max-width: 480px; }
      .symbol { font-size: 4rem; margin-bottom: 1rem; }
      h1 { font-family: var(--serif); font-size: 2rem; margin-bottom: 1rem; }
      .domain { font-family: var(--mono); font-weight: 600; }
      .stats { font-family: var(--mono); margin: 1.5rem 0; font-size: 1.1rem; }
      .countdown { color: #666; margin: 1rem 0 2rem; }
      .quote { font-family: var(--serif); font-style: italic; color: #444; margin: 1.5rem 0 2rem; }
      .actions { display: flex; gap: 1rem; justify-content: center; }
      button { font-family: var(--sans); padding: 0.6rem 1.2rem; border: 1px solid #111; background: #fff; cursor: pointer; }
      button.primary { background: #111; color: #fff; }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="symbol">⛔</div>
      <h1>blocked</h1>
      <p>Limit harian <span class="domain" id="domain">—</span> habis</p>
      <p class="stats" id="stats">— / —</p>
      <p class="countdown" id="countdown">Reset pukul 00:00</p>
      <p class="quote">"Disiplin hari ini, bebas besok."</p>
      <div class="actions">
        <button id="back">Kembali</button>
        <button id="settings" class="primary">Buka Settings</button>
      </div>
    </div>
    <script type="module" src="./main.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Tulis main.ts**

`entrypoints/blocked/main.ts`:
```typescript
const params = new URLSearchParams(window.location.search);
const domain = params.get('domain') ?? '—';
document.getElementById('domain')!.textContent = domain;

async function loadStats(): Promise<void> {
  const res = (await browser.runtime.sendMessage({ type: 'getRemaining', domain })) as
    | { remainingSeconds: number | null; limitSeconds: number | null }
    | undefined;
  if (res && res.limitSeconds !== null) {
    const used = res.limitSeconds - (res.remainingSeconds ?? 0);
    const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    document.getElementById('stats')!.textContent = `${fmt(used)} / ${fmt(res.limitSeconds)}`;
  }
}

function updateCountdown(): void {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  const diff = midnight.getTime() - now.getTime();
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  document.getElementById('countdown')!.textContent = `Reset pukul 00:00 (${h}h ${m}m lagi)`;
}

document.getElementById('back')!.addEventListener('click', () => history.back());
document.getElementById('settings')!.addEventListener('click', () => browser.runtime.openOptionsPage());

void loadStats();
updateCountdown();
setInterval(updateCountdown, 60_000);
```

- [ ] **Step 3: Manual verification**

Run: `bun run dev`
Load extension di Chrome. Buka `chrome://extensions` → details extension → "extension options" tidak ada ( belum). Test block page: buka tab baru, navigasi ke `chrome-extension://<id>/blocked.html?domain=instagram.com`. Expected: halaman block tampil dengan domain "instagram.com", countdown reset, tombol Kembali & Settings. Hentikan dev server.

- [ ] **Step 4: Commit**

```bash
git add entrypoints/blocked/
git commit -m "feat: add block page with countdown and stats"
```

---

## Task 7: Content Script Banner

**Files:**
- Create: `entrypoints/content.ts`

**Interfaces:**
- Consumes: `normalizeDomain` dari `utils/domain.ts`, `runtime.sendMessage` untuk minta sisa waktu ke background.
- Produces: Overlay badge top-right yang menampilkan `MM:SS tersisa`, update tiap detik. Anti-tamper via `MutationObserver` re-inject. Kuning saat <5 menit, merah saat habis.

- [ ] **Step 1: Tulis content script**

`entrypoints/content.ts`:
```typescript
import { defineContentScript } from '#imports';
import { normalizeDomain } from '../utils/domain';

export default defineContentScript({
  matches: ['<all_urls>'],
  async main() {
    const domain = normalizeDomain(window.location.href);
    if (!domain) return;
    const settings = await browser.runtime.sendMessage({ type: 'isTracked', domain });
    if (!settings) return;

    const BANNER_ID = 'screentime-guard-banner';
    let banner: HTMLDivElement | null = null;

    function createBanner(): HTMLDivElement {
      const el = document.createElement('div');
      el.id = BANNER_ID;
      el.style.cssText = [
        'position:fixed',
        'top:12px',
        'right:12px',
        'z-index:2147483647',
        'padding:6px 12px',
        'border-radius:8px',
        'background:rgba(17,17,17,0.7)',
        'backdrop-filter:blur(8px)',
        '-webkit-backdrop-filter:blur(8px)',
        'color:#fff',
        'font-family:Geist Mono,ui-monospace,monospace',
        'font-size:13px',
        'border:1px solid rgba(255,255,255,0.15)',
        'pointer-events:none',
        'user-select:none',
      ].join(';');
      document.documentElement.appendChild(el);
      return el;
    }

    function ensureBanner(): HTMLDivElement {
      const existing = document.getElementById(BANNER_ID) as HTMLDivElement | null;
      if (existing) return existing;
      return createBanner();
    }

    function fmt(s: number): string {
      const m = Math.floor(s / 60);
      const sec = s % 60;
      return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
    }

    async function update(): Promise<void> {
      banner = ensureBanner();
      const res = (await browser.runtime.sendMessage({ type: 'getRemaining', domain })) as
        | { remainingSeconds: number | null }
        | undefined;
      if (!res || res.remainingSeconds === null) {
        banner.textContent = '';
        return;
      }
      const remaining = res.remainingSeconds;
      banner.textContent = `⏱ ${fmt(remaining)} tersisa`;
      if (remaining <= 0) banner.style.color = '#ef4444';
      else if (remaining <= 300) banner.style.color = '#facc15';
      else banner.style.color = '#fff';
    }

    const observer = new MutationObserver(() => {
      if (!document.getElementById(BANNER_ID)) {
        banner = null;
        void update();
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: false });

    void update();
    setInterval(update, 1000);
  },
});
```

- [ ] **Step 2: Tambahkan message handler `isTracked` di background**

Modify `entrypoints/background.ts` — tambahkan case di `runtime.onMessage` listener:
```typescript
if (msg?.type === 'isTracked') {
  (async () => {
    const s = await loadSettings();
    sendResponse(s.sites.some((site) => site.domain === msg.domain));
  })();
  return true;
}
```

- [ ] **Step 3: Manual verification**

Run: `bun run dev`
Load extension. Tambahkan `instagram.com` limit 60 menit via options page (atau langsung set storage via devtools). Buka `https://instagram.com`. Expected: badge "⏱ 60:00 tersisa" muncul top-right, update tiap detik. Coba hapus node via DevTools → harus re-appear dalam 1 detik. Hentikan dev server.

- [ ] **Step 4: Commit**

```bash
git add entrypoints/content.ts entrypoints/background.ts
git commit -m "feat: add content script banner overlay with anti-tamper"
```

---

## Task 8: Popup

**Files:**
- Create: `entrypoints/popup/index.html`
- Create: `entrypoints/popup/main.ts`

**Interfaces:**
- Consumes: `settingsItem`, `usageTodayItem` dari `utils/storage.ts`, `localDateIso`.
- Produces: Popup toolbar menampilkan daftar site di watchlist, timer terpakai/limit, progress bar, link ke options.

- [ ] **Step 1: Tulis HTML**

`entrypoints/popup/index.html`:
```html
<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>ScreenTime Guard</title>
    <style>
      :root { --sans: 'Geist Mono', ui-monospace, monospace; --serif: serif; --mono: 'JetBrains Mono', monospace; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: var(--sans); width: 320px; background: #fff; color: #111; padding: 12px; }
      header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
      h1 { font-family: var(--serif); font-size: 14px; }
      .settings-link { font-size: 12px; color: #666; cursor: pointer; background: none; border: none; }
      .site { margin-bottom: 12px; }
      .site-name { font-family: var(--mono); font-size: 12px; font-weight: 600; display: flex; align-items: center; gap: 6px; }
      .site-time { font-family: var(--mono); font-size: 11px; color: #444; margin: 4px 0; display: flex; justify-content: space-between; }
      .bar { height: 4px; background: #eee; border-radius: 2px; overflow: hidden; }
      .bar-fill { height: 100%; background: #22c55e; transition: width 1s linear; }
      .bar-fill.warn { background: #facc15; }
      .bar-fill.danger { background: #ef4444; }
      footer { font-family: var(--mono); font-size: 10px; color: #999; margin-top: 8px; text-align: center; }
      .empty { font-family: var(--serif); font-style: italic; color: #666; text-align: center; padding: 24px 0; }
    </style>
  </head>
  <body>
    <header>
      <h1>ScreenTime Guard</h1>
      <button class="settings-link" id="settings">⚙ Settings</button>
    </header>
    <div id="sites"></div>
    <footer>Reset pukul 00:00</footer>
    <script type="module" src="./main.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Tulis main.ts**

`entrypoints/popup/main.ts`:
```typescript
import { settingsItem, usageTodayItem } from '../../utils/storage';

function fmt(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function fmtLimit(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:00`;
  return `${m}:00`;
}

async function render(): Promise<void> {
  const container = document.getElementById('sites')!;
  const settings = await settingsItem.getValue();
  const usage = await usageTodayItem.getValue();

  if (settings.sites.length === 0) {
    container.innerHTML = '<div class="empty">Tambahkan website pertama Anda di Settings.</div>';
    return;
  }

  const sorted = [...settings.sites].sort((a, b) => {
    const ua = usage?.domains[a.domain] ?? 0;
    const ub = usage?.domains[b.domain] ?? 0;
    return ub - ua;
  });

  container.innerHTML = sorted.map((site) => {
    const used = usage?.domains[site.domain] ?? 0;
    const limitSec = site.limitMinutes * 60;
    const remaining = Math.max(0, limitSec - used);
    const pct = Math.min(100, (used / limitSec) * 100);
    const cls = pct >= 95 ? 'danger' : pct >= 80 ? 'warn' : '';
    return `
      <div class="site">
        <div class="site-name">● ${site.domain}</div>
        <div class="site-time"><span>${fmt(used)} / ${fmtLimit(site.limitMinutes)}</span><span>⏱ ${fmt(remaining)} tersisa</span></div>
        <div class="bar"><div class="bar-fill ${cls}" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('');
}

document.getElementById('settings')!.addEventListener('click', () => browser.runtime.openOptionsPage());

void render();
setInterval(render, 1000);
```

- [ ] **Step 3: Manual verification**

Run: `bun run dev`
Klik icon extension di toolbar. Expected: popup tampil, daftar site (kosong dulu → tampilkan "Tambahkan website pertama Anda di Settings"). Klik "⚙ Settings" → buka options page (atau error jika belum ada — akan selesai di Task 9). Hentikan dev server.

- [ ] **Step 4: Commit**

```bash
git add entrypoints/popup/
git commit -m "feat: add popup with timer list and progress bars"
```

---

## Task 9: Options Page

**Files:**
- Create: `entrypoints/options/index.html`
- Create: `entrypoints/options/main.ts`

**Interfaces:**
- Consumes: `settingsItem`, `usageTodayItem`, `usageYesterdayItem`, `defaultSettings` dari `utils/storage.ts`; `normalizeDomain`, `isValidDomain`, `isDuplicate` dari `utils/domain.ts`.
- Produces: 3 tab — Websites (CRUD), Statistik (hari ini + kemarin), Pengaturan (toggle notifikasi, threshold, jam reset locked).

- [ ] **Step 1: Tulis HTML**

`entrypoints/options/index.html`:
```html
<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="manifest.open_in_tab" content="true" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Settings — ScreenTime Guard</title>
    <style>
      :root { --sans: 'Geist Mono', ui-monospace, monospace; --serif: serif; --mono: 'JetBrains Mono', monospace; }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body { font-family: var(--sans); background: #fafafa; color: #111; padding: 2rem; max-width: 720px; margin: 0 auto; }
      h1 { font-family: var(--serif); font-size: 1.5rem; margin-bottom: 1rem; }
      .tabs { display: flex; gap: 1rem; border-bottom: 1px solid #ddd; margin-bottom: 1.5rem; }
      .tab { padding: 0.5rem 1rem; cursor: pointer; background: none; border: none; font-family: var(--sans); font-size: 14px; }
      .tab.active { border-bottom: 2px solid #111; font-weight: 600; }
      .panel { display: none; }
      .panel.active { display: block; }
      table { width: 100%; border-collapse: collapse; margin-bottom: 1rem; }
      th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid #eee; font-family: var(--mono); font-size: 13px; }
      th { font-weight: 600; }
      button { font-family: var(--sans); padding: 6px 12px; border: 1px solid #111; background: #fff; cursor: pointer; font-size: 13px; }
      button.primary { background: #111; color: #fff; }
      button.danger { border-color: #ef4444; color: #ef4444; }
      .form { display: grid; grid-template-columns: 1fr 120px auto; gap: 8px; margin-bottom: 1rem; }
      input { font-family: var(--mono); padding: 6px 8px; border: 1px solid #ddd; font-size: 13px; }
      .row-actions { display: flex; gap: 4px; }
      .warn { color: #f59e0b; }
      .setting-row { display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px solid #eee; }
      .setting-label { font-size: 14px; }
      .setting-value { font-family: var(--mono); }
      .toggle { width: 40px; height: 22px; background: #ccc; border-radius: 11px; position: relative; cursor: pointer; }
      .toggle.on { background: #22c55e; }
      .toggle::after { content:''; position:absolute; top:2px; left:2px; width:18px; height:18px; background:#fff; border-radius:50%; transition: left 0.2s; }
      .toggle.on::after { left: 20px; }
      .error { color: #ef4444; font-size: 12px; margin-top: 4px; }
    </style>
  </head>
  <body>
    <h1>ScreenTime Guard — Settings</h1>
    <div class="tabs">
      <button class="tab active" data-tab="websites">Websites</button>
      <button class="tab" data-tab="stats">Statistik</button>
      <button class="tab" data-tab="settings">Pengaturan</button>
    </div>

    <div class="panel active" id="panel-websites">
      <div class="form">
        <input id="new-domain" placeholder="domain.com" />
        <input id="new-limit" type="number" placeholder="menit" />
        <button id="add-btn" class="primary">+ Tambah</button>
      </div>
      <div class="error" id="form-error"></div>
      <table id="sites-table">
        <thead><tr><th>Domain</th><th>Limit (menit)</th><th></th></tr></thead>
        <tbody></tbody>
      </table>
    </div>

    <div class="panel" id="panel-stats">
      <h2 style="font-family:var(--serif);font-size:1.1rem;margin-bottom:0.5rem">Hari ini</h2>
      <table id="today-table"><tbody></tbody></table>
      <h2 style="font-family:var(--serif);font-size:1.1rem;margin:1.5rem 0 0.5rem">Kemarin</h2>
      <table id="yesterday-table"><tbody></tbody></table>
    </div>

    <div class="panel" id="panel-settings">
      <div class="setting-row">
        <span class="setting-label">Notifikasi</span>
        <div class="toggle" id="notif-toggle"></div>
      </div>
      <div class="setting-row">
        <span class="setting-label">Peringatan sebelum limit</span>
        <input id="threshold" type="number" style="width:80px" />
      </div>
      <div class="setting-row">
        <span class="setting-label">Jam reset harian</span>
        <span class="setting-value">00:00 (locked)</span>
      </div>
    </div>

    <script type="module" src="./main.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Tulis main.ts**

`entrypoints/options/main.ts`:
```typescript
import {
  settingsItem,
  usageTodayItem,
  usageYesterdayItem,
  defaultSettings,
  type Site,
} from '../../utils/storage';
import { normalizeDomain, isValidDomain, isDuplicate } from '../../utils/domain';

function fmt(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

let currentSettings = defaultSettings;

async function loadSettings(): Promise<void> {
  currentSettings = await settingsItem.getValue();
}

async function saveSettings(next: typeof currentSettings): Promise<void> {
  currentSettings = next;
  await settingsItem.setValue(next);
  await renderAll();
}

async function renderSites(): Promise<void> {
  const tbody = document.querySelector('#sites-table tbody')!;
  tbody.innerHTML = currentSettings.sites.map((site) => `
    <tr>
      <td>${site.domain}</td>
      <td>${site.limitMinutes}</td>
      <td class="row-actions">
        <button data-edit="${site.domain}">✏</button>
        <button class="danger" data-del="${site.domain}">🗑</button>
      </td>
    </tr>
  `).join('');
}

async function renderStats(): Promise<void> {
  const settings = await settingsItem.getValue();
  const today = await usageTodayItem.getValue();
  const yesterday = await usageYesterdayItem.getValue();

  const renderTable = (tableId: string, usage: { domains: Record<string, number> } | null, isYesterday: boolean) => {
    const tbody = document.querySelector(`#${tableId} tbody`)!;
    if (!usage || Object.keys(usage.domains).length === 0) {
      tbody.innerHTML = '<tr><td style="color:#999">Belum ada data.</td></tr>';
      return;
    }
    tbody.innerHTML = settings.sites.map((site) => {
      const used = usage.domains[site.domain] ?? 0;
      const limitSec = site.limitMinutes * 60;
      const warn = isYesterday && used > limitSec ? ' <span class="warn">⚠</span>' : '';
      return `<tr><td>${site.domain}</td><td>${fmt(used)} / ${fmt(limitSec)}${warn}</td></tr>`;
    }).join('');
  };
  renderTable('today-table', today, false);
  renderTable('yesterday-table', yesterday, true);
}

async function renderSettings(): Promise<void> {
  const toggle = document.getElementById('notif-toggle')!;
  toggle.classList.toggle('on', currentSettings.notificationsEnabled);
  (document.getElementById('threshold') as HTMLInputElement).value =
    String(currentSettings.warningThresholdMinutes);
}

async function renderAll(): Promise<void> {
  await renderSites();
  await renderStats();
  await renderSettings();
}

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`panel-${(tab as HTMLElement).dataset.tab}`)!.classList.add('active');
  });
});

document.getElementById('add-btn')!.addEventListener('click', async () => {
  const domainInput = document.getElementById('new-domain') as HTMLInputElement;
  const limitInput = document.getElementById('new-limit') as HTMLInputElement;
  const errEl = document.getElementById('form-error')!;
  errEl.textContent = '';

  const raw = domainInput.value.trim();
  const domain = normalizeDomain(raw);
  if (!isValidDomain(domain)) {
    errEl.textContent = 'Domain tidak valid.';
    return;
  }
  if (isDuplicate(domain, currentSettings.sites)) {
    errEl.textContent = 'Domain sudah ada di daftar.';
    return;
  }
  const limit = parseInt(limitInput.value, 10);
  if (!Number.isFinite(limit) || limit <= 0) {
    errEl.textContent = 'Limit harus angka > 0.';
    return;
  }
  await saveSettings({
    ...currentSettings,
    sites: [...currentSettings.sites, { domain, limitMinutes: limit }],
  });
  domainInput.value = '';
  limitInput.value = '';
});

document.querySelector('#sites-table tbody')!.addEventListener('click', async (e) => {
  const target = e.target as HTMLElement;
  const del = target.dataset.del;
  const edit = target.dataset.edit;
  if (del) {
    await saveSettings({ ...currentSettings, sites: currentSettings.sites.filter((s) => s.domain !== del) });
  } else if (edit) {
    const site = currentSettings.sites.find((s) => s.domain === edit);
    if (!site) return;
    const newLimit = prompt(`Limit baru untuk ${edit} (menit):`, String(site.limitMinutes));
    if (newLimit === null) return;
    const n = parseInt(newLimit, 10);
    if (!Number.isFinite(n) || n <= 0) return;
    await saveSettings({
      ...currentSettings,
      sites: currentSettings.sites.map((s) => (s.domain === edit ? { ...s, limitMinutes: n } : s)),
    });
  }
});

document.getElementById('notif-toggle')!.addEventListener('click', async () => {
  await saveSettings({ ...currentSettings, notificationsEnabled: !currentSettings.notificationsEnabled });
});

document.getElementById('threshold')!.addEventListener('change', async (e) => {
  const n = parseInt((e.target as HTMLInputElement).value, 10);
  if (Number.isFinite(n) && n > 0) {
    await saveSettings({ ...currentSettings, warningThresholdMinutes: n });
  }
});

void loadSettings().then(renderAll);
setInterval(renderStats, 1000);
```

- [ ] **Step 3: Manual verification**

Run: `bun run dev`
Klik icon extension → popup → "⚙ Settings" → options page terbuka di tab baru. Test:
1. Tab Websites: tambah `instagram.com` limit 60 → muncul di tabel. Tambah lagi `instagram.com` → error "Domain sudah ada". Edit limit → ganti ke 30. Hapus → hilang.
2. Tab Statistik: tampilkan "Belum ada data" (belum ada usage).
3. Tab Pengaturan: toggle notifikasi, ubah threshold. Refresh page → value tetap (persisted).
Hentikan dev server.

- [ ] **Step 4: Commit**

```bash
git add entrypoints/options/
git commit -m "feat: add options page (websites CRUD, stats, settings)"
```

---

## Task 10: Cross-browser Build & Manual Test

**Files:**
- Modify: `wxt.config.ts` (tambah `browser_specific_settings` untuk Firefox jika perlu).
- No new files.

**Interfaces:**
- Consumes: semua task sebelumnya.
- Produces: Extension yang build-able untuk Chrome, Edge, Firefox. Manual smoke test per browser.

- [ ] **Step 1: Build untuk Chrome**

Run:
```bash
bun run build
```
Expected: output di `.output/chrome-mv3/`. Tidak ada error. Load unpacked di Chrome → extension jalan.

- [ ] **Step 2: Build untuk Firefox**

Run:
```bash
bun run build:firefox
```
Expected: output di `.output/firefox-mv2/` (atau mv3). Load temporary addon via `about:debugging` → extension jalan.

- [ ] **Step 3: Manual test checklist di Chrome**

Load extension di Chrome. Jalankan:
1. Tambah `instagram.com` limit 1 menit via options.
2. Buka `https://instagram.com`, biarkan tab active 1 menit.
3. Expected: badge banner muncul top-right, update tiap detik. Saat habis → redirect ke block page. Notifikasi "di-block" muncul.
4. Buka `instagram.com` lagi → langsung redirect ke block page.
5. Pindah tab di tengah menit → timer pause (badge freeze). Balik → resume.
6. Klik icon extension → popup tampil dengan timer & progress bar.
7. Buka options → tab statistik tampilkan usage hari ini.

- [ ] **Step 4: Manual test checklist di Firefox**

Repeat step 3 di Firefox via `about:debugging` → Load Temporary Add-on → pilih `manifest.json` di `.output/firefox-mv2/`.

- [ ] **Step 5: Run all unit & integration tests**

Run:
```bash
bun run test
```
Expected: all tests PASS (domain, storage, tracker, background).

- [ ] **Step 6: Commit build config tweaks jika ada**

```bash
git add wxt.config.ts
git commit -m "chore: cross-browser build verification (chrome, firefox)"
```

---

## Self-Review Checklist

Setelah implementasi selesai, verifikasi:

- [ ] Semua unit test lulus (`bun run test`).
- [ ] `bun run build` sukses untuk Chrome & Firefox.
- [ ] Manual test checklist Chrome lulus (step 3 Task 10).
- [ ] Manual test checklist Firefox lulus (step 4 Task 10).
- [ ] Typography di seluruh UI konsisten (Geist Mono, sans-serif, Tailwind v4).
- [ ] Reset tengah malam berfungsi (test dengan mock waktu atau tunggu hari berikutnya).
- [ ] Notifikasi muncul 5 menit sebelum limit & saat di-block, closeable.
- [ ] Banner overlay anti-tamper (re-inject setelah dihapus).
- [ ] Subdomain (`m.instagram.com`) ter-normalisasi ke `instagram.com`.
- [ ] Popup progress bar warna berubah (hijau → kuning 80% → merah 95%+).
