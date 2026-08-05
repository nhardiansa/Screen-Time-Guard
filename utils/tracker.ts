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
  private storedSeconds: Record<string, number> = {};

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
      this.status = 'idle';
      this.state.activeDomain = null;
      this.state.sessionStart = null;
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
    this.checkLimit(domain);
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
      this.checkLimit(domain);
    }
    return { accumulated: this.state.accumulatedSincePersist, status: this.status, domain: this.state.activeDomain };
  }

  private checkLimit(domain: string): void {
    const limit = this.limitResolver(domain);
    if (limit !== null && this.getAccumulatedTotal(domain) >= limit) {
      this.status = 'blocking';
      this.blockedDomain = domain;
    }
  }

  private getAccumulatedTotal(domain: string): number {
    return this.state.accumulatedSincePersist + this.getStoredSeconds(domain);
  }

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
