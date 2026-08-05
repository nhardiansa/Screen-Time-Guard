import '../styles.css';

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

document.getElementById('back')!.addEventListener('click', async () => {
  if (history.length > 1) {
    history.back();
  } else {
    try {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (tab?.id !== undefined) await browser.tabs.remove(tab.id);
    } catch {
      // gagal menutup tab; abaikan
    }
  }
});
document.getElementById('settings')!.addEventListener('click', () => browser.runtime.openOptionsPage());

void loadStats();
updateCountdown();
setInterval(updateCountdown, 60_000);
