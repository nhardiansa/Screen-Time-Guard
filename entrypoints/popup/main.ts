import { settingsItem, usageTodayItem } from '../../utils/storage';

function fmt(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function fmtLimit(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:00`;
  return `${m}:00`;
}

async function render(): Promise<void> {
  const container = document.getElementById('sites')!;
  const settings = await settingsItem.getValue();
  const usage = await usageTodayItem.getValue();

  if (settings.sites.length === 0) {
    container.innerHTML = '<div class="empty">Tambahkan website pertama Anda di Settings.</div>';
    return;
  }

  const sorted = [...settings.sites].sort((a, b) => {
    const ua = usage?.domains[a.domain] ?? 0;
    const ub = usage?.domains[b.domain] ?? 0;
    return ub - ua;
  });

  container.innerHTML = sorted.map((site) => {
    const used = usage?.domains[site.domain] ?? 0;
    const limitSec = site.limitMinutes * 60;
    const remaining = Math.max(0, limitSec - used);
    const pct = limitSec > 0 ? Math.min(100, (used / limitSec) * 100) : 0;
    const cls = pct >= 95 ? 'danger' : pct >= 80 ? 'warn' : '';
    return `
      <div class="site">
        <div class="site-name">● ${site.domain}</div>
        <div class="site-time"><span>${fmt(used)} / ${fmtLimit(site.limitMinutes)}</span><span>⏱ ${fmt(remaining)} tersisa</span></div>
        <div class="bar"><div class="bar-fill ${cls}" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('');
}

document.getElementById('settings')!.addEventListener('click', () => browser.runtime.openOptionsPage());

void render();
setInterval(render, 1000);
