import { defineBackground } from '#imports';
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
  (browser.runtime.getURL as (path: string) => string)(
    `/blocked.html?domain=${encodeURIComponent(domain)}`,
  );

let settings: Settings | null = null;
let tracker: Tracker | null = null;
const warnedDomains = new Set<string>();
const notifiedBlockedDomains = new Set<string>();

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
  await loadSettings();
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
    try {
      await browser.tabs.update(tab.id, { url: BLOCK_PAGE_URL(domain) });
    } catch {
      // tab bisa saja sudah ditutup; redirect dianggap opsional
    }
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
    warnedDomains.clear();
    notifiedBlockedDomains.clear();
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
  tracker.setStoredSeconds(delta.domain, next.domains[delta.domain] ?? 0);
}

export async function maybeNotify(domain: string): Promise<void> {
  const s = await loadSettings();
  if (!s.notificationsEnabled) return;
  const usage = await usageTodayItem.getValue();
  const used = usage?.domains[domain] ?? 0;
  const limit = limitResolver(domain);
  if (limit === null) return;
  const remaining = limit - used;
  const threshold = s.warningThresholdMinutes * 60;
  if (remaining > 0 && remaining <= threshold) {
    if (warnedDomains.has(domain)) return;
    try {
      await browser.notifications.create({
        type: 'basic',
        iconUrl: browser.runtime.getURL('/icon/icon-48.png'),
        title: 'ScreenTime Guard',
        message: `${domain}: ${Math.ceil(remaining / 60)} menit tersisa`,
      });
      warnedDomains.add(domain);
    } catch {
      // notifikasi tidak wajib; abaikan bila platform menolak
    }
  }
}

export async function notifyBlocked(domain: string): Promise<void> {
  const s = await loadSettings();
  if (!s.notificationsEnabled) return;
  if (notifiedBlockedDomains.has(domain)) return;
  try {
    await browser.notifications.create({
      type: 'basic',
      iconUrl: browser.runtime.getURL('/icon/icon-48.png'),
      title: 'ScreenTime Guard',
      message: `Website di-block: ${domain}`,
    });
    notifiedBlockedDomains.add(domain);
  } catch {
    // notifikasi tidak wajib; abaikan bila platform menolak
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
      await notifyBlocked(result.domain);
      const tabs = await browser.tabs.query({ active: true, currentWindow: true });
      for (const tab of tabs) {
        if (tab.id !== undefined) {
          try {
            await browser.tabs.update(tab.id, { url: BLOCK_PAGE_URL(result.domain) });
          } catch {
            // tab bisa saja sudah ditutup; redirect dianggap opsional
          }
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
  settingsItem.watch((newValue) => {
    settings = newValue;
  });
  browser.tabs.onActivated.addListener(() => {
    void handleActivation();
  });
  browser.tabs.onUpdated.addListener((_id, _info, tab) => {
    void handleTabUpdate(tab);
  });
  browser.windows.onFocusChanged.addListener((windowId) => {
    if (windowId === browser.windows.WINDOW_ID_NONE) {
      tracker?.onTabDeactivated();
      return;
    }
    void handleActivation();
  });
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
    if (msg?.type === 'isTracked') {
      void (async () => {
        const s = await loadSettings();
        sendResponse(s.sites.some((site) => site.domain === msg.domain));
      })();
      return true;
    }
    if (msg?.type === 'getRemaining') {
      void (async () => {
        await loadSettings();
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
