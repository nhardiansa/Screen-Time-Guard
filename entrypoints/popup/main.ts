import '../styles.css';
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
    container.innerHTML = '<div class="italic text-neutral-500 text-center py-6">Tambahkan website pertama Anda di Settings.</div>';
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
    const barColor = pct >= 95 ? 'bg-red-500' : pct >= 80 ? 'bg-yellow-500' : 'bg-green-500';
    return `
      <div class="mb-3">
        <div class="font-mono text-xs font-semibold flex items-center gap-1.5">● ${site.domain}</div>
        <div class="font-mono text-[11px] text-neutral-700 my-1 flex justify-between"><span>${fmt(used)} / ${fmtLimit(site.limitMinutes)}</span><span>⏱ ${fmt(remaining)} tersisa</span></div>
        <div class="h-1 bg-neutral-200 rounded overflow-hidden"><div class="h-full ${barColor} transition-[width] duration-1000 ease-linear" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('');
}

document.getElementById('settings')!.addEventListener('click', () => browser.runtime.openOptionsPage());

void render();
setInterval(render, 1000);
