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
