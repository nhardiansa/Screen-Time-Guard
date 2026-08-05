import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storage } from '#imports';
import { settingsItem, usageTodayItem, emptyUsageForToday } from '../utils/storage';

describe('background enforcement', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.restoreAllMocks();
    vi.resetModules();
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
