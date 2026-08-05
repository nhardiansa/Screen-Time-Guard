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
