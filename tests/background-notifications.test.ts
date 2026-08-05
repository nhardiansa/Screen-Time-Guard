import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { settingsItem, usageTodayItem, emptyUsageForToday } from '../utils/storage';

describe('background notifications', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    vi.restoreAllMocks();
    vi.resetModules();
  });

  it('warns once per domain, not on every tick', async () => {
    await settingsItem.setValue({
      schemaVersion: '1',
      sites: [{ domain: 'instagram.com', limitMinutes: 10 }],
      notificationsEnabled: true,
      warningThresholdMinutes: 5,
    });
    const usage = emptyUsageForToday();
    usage.domains['instagram.com'] = 300;
    await usageTodayItem.setValue(usage);

    const { maybeNotify } = await import('../entrypoints/background');
    const notifSpy = vi.spyOn(fakeBrowser.notifications, 'create');
    await maybeNotify('instagram.com');
    await maybeNotify('instagram.com');
    await maybeNotify('instagram.com');
    expect(notifSpy).toHaveBeenCalledTimes(1);
  });

  it('notifies once when a site becomes blocked', async () => {
    await settingsItem.setValue({
      schemaVersion: '1',
      sites: [{ domain: 'instagram.com', limitMinutes: 1 }],
      notificationsEnabled: true,
      warningThresholdMinutes: 5,
    });
    const usage = emptyUsageForToday();
    usage.domains['instagram.com'] = 60;
    await usageTodayItem.setValue(usage);

    const { notifyBlocked } = await import('../entrypoints/background');
    const notifSpy = vi.spyOn(fakeBrowser.notifications, 'create');
    await notifyBlocked('instagram.com');
    await notifyBlocked('instagram.com');
    expect(notifSpy).toHaveBeenCalledTimes(1);
  });

  it('de-duplicates overlapping warning calls made concurrently', async () => {
    await settingsItem.setValue({
      schemaVersion: '1',
      sites: [{ domain: 'instagram.com', limitMinutes: 10 }],
      notificationsEnabled: true,
      warningThresholdMinutes: 5,
    });
    const usage = emptyUsageForToday();
    usage.domains['instagram.com'] = 300;
    await usageTodayItem.setValue(usage);

    const { maybeNotify } = await import('../entrypoints/background');
    const notifSpy = vi.spyOn(fakeBrowser.notifications, 'create').mockResolvedValue(void 0);

    const p1 = maybeNotify('instagram.com');
    const p2 = maybeNotify('instagram.com');
    await Promise.all([p1, p2]);
    expect(notifSpy).toHaveBeenCalledTimes(1);
  });

  it('de-duplicates overlapping blocked notifications made concurrently', async () => {
    await settingsItem.setValue({
      schemaVersion: '1',
      sites: [{ domain: 'instagram.com', limitMinutes: 1 }],
      notificationsEnabled: true,
      warningThresholdMinutes: 5,
    });
    const usage = emptyUsageForToday();
    usage.domains['instagram.com'] = 60;
    await usageTodayItem.setValue(usage);

    const { notifyBlocked } = await import('../entrypoints/background');
    const notifSpy = vi.spyOn(fakeBrowser.notifications, 'create').mockResolvedValue(void 0);

    const p1 = notifyBlocked('instagram.com');
    const p2 = notifyBlocked('instagram.com');
    await Promise.all([p1, p2]);
    expect(notifSpy).toHaveBeenCalledTimes(1);
  });

  it('does not suppress future warnings when notification creation fails', async () => {
    await settingsItem.setValue({
      schemaVersion: '1',
      sites: [{ domain: 'instagram.com', limitMinutes: 10 }],
      notificationsEnabled: true,
      warningThresholdMinutes: 5,
    });
    const usage = emptyUsageForToday();
    usage.domains['instagram.com'] = 300;
    await usageTodayItem.setValue(usage);

    const { maybeNotify } = await import('../entrypoints/background');
    const notifSpy = vi.spyOn(fakeBrowser.notifications, 'create');
    notifSpy.mockRejectedValueOnce(new Error('denied'));
    await maybeNotify('instagram.com');
    await maybeNotify('instagram.com');
    expect(notifSpy).toHaveBeenCalledTimes(2);
  });
});
