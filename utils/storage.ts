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
