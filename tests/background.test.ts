import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { storage } from '#imports';
import {
  settingsItem,
  usageTodayItem,
  usageYesterdayItem,
  trackerStateItem,
  emptyUsageForToday,
} from '../utils/storage';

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

  it('resets usage at midnight rollover and archives to yesterday', async () => {
    const yesterday = { date: '2020-01-01', domains: { 'instagram.com': 3600 } };
    await usageTodayItem.setValue(yesterday as any);
    const { checkReset } = await import('../entrypoints/background');
    await checkReset();
    const today = await usageTodayItem.getValue();
    expect(today?.date).not.toBe('2020-01-01');
    expect(today?.domains).toEqual({});
    const archived = await usageYesterdayItem.getValue();
    expect(archived).toEqual(yesterday);
  });

  it('redirects the block page only once per blocking episode', async () => {
    vi.useFakeTimers();
    try {
      await settingsItem.setValue({
        schemaVersion: '1',
        sites: [{ domain: 'instagram.com', limitMinutes: 1 }],
        notificationsEnabled: false,
        warningThresholdMinutes: 5,
      });
      const usage = emptyUsageForToday();
      usage.domains['instagram.com'] = 60;
      await usageTodayItem.setValue(usage);

      vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([{ id: 1, url: 'https://instagram.com/' }] as any);
      const updateSpy = vi.spyOn(fakeBrowser.tabs, 'update');

      const { handleActivation } = await import('../entrypoints/background');
      await handleActivation();

      await vi.advanceTimersByTimeAsync(3000);
      expect(updateSpy).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shouldRedirectBlocked is true once per domain then false', async () => {
    const { shouldRedirectBlocked } = await import('../entrypoints/background');
    expect(shouldRedirectBlocked('instagram.com')).toBe(true);
    expect(shouldRedirectBlocked('instagram.com')).toBe(false);
    expect(shouldRedirectBlocked('twitter.com')).toBe(true);
  });

  it('re-arms shouldRedirectBlocked after midnight reset', async () => {
    const { shouldRedirectBlocked, checkReset } = await import('../entrypoints/background');
    expect(shouldRedirectBlocked('instagram.com')).toBe(true);
    expect(shouldRedirectBlocked('instagram.com')).toBe(false);
    await usageTodayItem.setValue({ date: '2020-01-01', domains: { 'instagram.com': 60 } } as any);
    await checkReset();
    expect(shouldRedirectBlocked('instagram.com')).toBe(true);
  });

  it('persists tracker state when a tracked tab is activated', async () => {
    vi.useFakeTimers();
    try {
      await settingsItem.setValue({
        schemaVersion: '1',
        sites: [{ domain: 'instagram.com', limitMinutes: 10 }],
        notificationsEnabled: false,
        warningThresholdMinutes: 5,
      });
      vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([{ id: 1, url: 'https://instagram.com/' }] as any);
      const { handleActivation } = await import('../entrypoints/background');
      await handleActivation();
      const state = await trackerStateItem.getValue();
      expect(state).toMatchObject({
        activeDomain: 'instagram.com',
        sessionStart: expect.any(Number),
        accumulatedSincePersist: 0,
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('persists tracker state and usage from the flush interval', async () => {
    vi.useFakeTimers();
    try {
      await settingsItem.setValue({
        schemaVersion: '1',
        sites: [{ domain: 'instagram.com', limitMinutes: 10 }],
        notificationsEnabled: false,
        warningThresholdMinutes: 5,
      });
      vi.spyOn(fakeBrowser.tabs, 'query').mockResolvedValue([{ id: 1, url: 'https://instagram.com/' }] as any);
      const { handleActivation } = await import('../entrypoints/background');
      await handleActivation();
      await trackerStateItem.setValue({ activeDomain: null, sessionStart: null, accumulatedSincePersist: 0 });
      await vi.advanceTimersByTimeAsync(6000);

      const usage = await usageTodayItem.getValue();
      expect(usage?.domains['instagram.com']).toBe(5);

      const state = await trackerStateItem.getValue();
      expect(state).toMatchObject({ activeDomain: 'instagram.com', sessionStart: expect.any(Number) });
    } finally {
      vi.useRealTimers();
    }
  });
});
