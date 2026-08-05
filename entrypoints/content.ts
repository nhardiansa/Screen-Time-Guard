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
        setTimeout(() => void update(), 700);
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: false });

    void update();
    setInterval(update, 1000);
  },
});
