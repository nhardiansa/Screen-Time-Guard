import '../styles.css';
import {
  settingsItem,
  usageTodayItem,
  usageYesterdayItem,
  defaultSettings,
  type Site,
} from '../../utils/storage';
import { normalizeDomain, isValidDomain, isDuplicate } from '../../utils/domain';

function fmt(s: number): string {
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

let currentSettings = defaultSettings;

async function loadSettings(): Promise<void> {
  currentSettings = await settingsItem.getValue();
}

async function saveSettings(next: typeof currentSettings): Promise<void> {
  currentSettings = next;
  await settingsItem.setValue(next);
  await renderAll();
}

async function renderSites(): Promise<void> {
  const tbody = document.querySelector('#sites-table tbody')!;
  tbody.innerHTML = currentSettings.sites.map((site) => `
    <tr>
      <td class="px-3 py-2 border-b border-neutral-200 font-mono text-sm">${site.domain}</td>
      <td class="px-3 py-2 border-b border-neutral-200 font-mono text-sm">${site.limitMinutes}</td>
      <td class="px-3 py-2 border-b border-neutral-200">
        <span class="flex gap-1">
          <button data-edit="${site.domain}" class="px-2 py-1 border border-neutral-900 bg-white cursor-pointer text-xs">✏</button>
          <button class="px-2 py-1 border border-red-500 text-red-500 bg-white cursor-pointer text-xs" data-del="${site.domain}">🗑</button>
        </span>
      </td>
    </tr>
  `).join('');
}

async function renderStats(): Promise<void> {
  const settings = await settingsItem.getValue();
  const today = await usageTodayItem.getValue();
  const yesterday = await usageYesterdayItem.getValue();

  const renderTable = (tableId: string, usage: { domains: Record<string, number> } | null, isYesterday: boolean) => {
    const tbody = document.querySelector(`#${tableId} tbody`)!;
    if (!usage || Object.keys(usage.domains).length === 0) {
      tbody.innerHTML = '<tr><td class="px-3 py-2 text-neutral-400 font-mono text-sm">Belum ada data.</td></tr>';
      return;
    }
    tbody.innerHTML = settings.sites.map((site) => {
      const used = usage.domains[site.domain] ?? 0;
      const limitSec = site.limitMinutes * 60;
      const warn = isYesterday && used > limitSec ? ' <span class="text-amber-500">⚠</span>' : '';
      return `<tr><td class="px-3 py-2 border-b border-neutral-200 font-mono text-sm">${site.domain}</td><td class="px-3 py-2 border-b border-neutral-200 font-mono text-sm">${fmt(used)} / ${fmt(limitSec)}${warn}</td></tr>`;
    }).join('');
  };
  renderTable('today-table', today, false);
  renderTable('yesterday-table', yesterday, true);
}

async function renderSettings(): Promise<void> {
  const toggle = document.getElementById('notif-toggle')!;
  const knob = toggle.querySelector('.toggle-knob') as HTMLElement | null;
  const bg = currentSettings.notificationsEnabled ? '#22c55e' : '#d4d4d4';
  toggle.style.backgroundColor = bg;
  if (knob) knob.style.left = currentSettings.notificationsEnabled ? '20px' : '2px';
  (document.getElementById('threshold') as HTMLInputElement).value =
    String(currentSettings.warningThresholdMinutes);
}

async function renderAll(): Promise<void> {
  await renderSites();
  await renderStats();
  await renderSettings();
}

const activeTabClass = ['border-b-2', 'border-neutral-900', 'font-semibold'];

document.querySelectorAll('[data-tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((t) => {
      t.classList.remove(...activeTabClass);
    });
    document.querySelectorAll('.panel').forEach((p) => {
      p.classList.add('hidden');
      p.classList.remove('block');
    });
    tab.classList.add(...activeTabClass);
    const panel = document.getElementById(`panel-${(tab as HTMLElement).dataset.tab}`)!;
    panel.classList.remove('hidden');
    panel.classList.add('block');
  });
});

document.getElementById('add-btn')!.addEventListener('click', async () => {
  const domainInput = document.getElementById('new-domain') as HTMLInputElement;
  const limitInput = document.getElementById('new-limit') as HTMLInputElement;
  const errEl = document.getElementById('form-error')!;
  errEl.textContent = '';

  const raw = domainInput.value.trim();
  const domain = normalizeDomain(raw);
  if (!isValidDomain(domain)) {
    errEl.textContent = 'Domain tidak valid.';
    return;
  }
  if (isDuplicate(domain, currentSettings.sites)) {
    errEl.textContent = 'Domain sudah ada di daftar.';
    return;
  }
  const limit = parseInt(limitInput.value, 10);
  if (!Number.isFinite(limit) || limit <= 0) {
    errEl.textContent = 'Limit harus angka > 0.';
    return;
  }
  await saveSettings({
    ...currentSettings,
    sites: [...currentSettings.sites, { domain, limitMinutes: limit }],
  });
  domainInput.value = '';
  limitInput.value = '';
});

document.querySelector('#sites-table tbody')!.addEventListener('click', async (e) => {
  const target = e.target as HTMLElement;
  const del = target.dataset.del;
  const edit = target.dataset.edit;
  if (del) {
    await saveSettings({ ...currentSettings, sites: currentSettings.sites.filter((s) => s.domain !== del) });
  } else if (edit) {
    const site = currentSettings.sites.find((s) => s.domain === edit);
    if (!site) return;
    const newLimit = prompt(`Limit baru untuk ${edit} (menit):`, String(site.limitMinutes));
    if (newLimit === null) return;
    const n = parseInt(newLimit, 10);
    if (!Number.isFinite(n) || n <= 0) return;
    await saveSettings({
      ...currentSettings,
      sites: currentSettings.sites.map((s) => (s.domain === edit ? { ...s, limitMinutes: n } : s)),
    });
  }
});

document.getElementById('notif-toggle')!.addEventListener('click', async () => {
  await saveSettings({ ...currentSettings, notificationsEnabled: !currentSettings.notificationsEnabled });
});

document.getElementById('threshold')!.addEventListener('change', async (e) => {
  const n = parseInt((e.target as HTMLInputElement).value, 10);
  if (Number.isFinite(n) && n > 0) {
    await saveSettings({ ...currentSettings, warningThresholdMinutes: n });
  }
});

void loadSettings().then(renderAll);
setInterval(renderStats, 1000);
