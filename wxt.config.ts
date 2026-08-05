import { defineConfig } from 'wxt';

export default defineConfig({
  manifest: {
    name: 'ScreenTime Guard',
    description: 'Batasi waktu kunjungan website harian. Reset 00:00 lokal.',
    version: '0.1.0',
    permissions: [
      'storage',
      'tabs',
      'windows',
      'idle',
      'alarms',
      'notifications',
      'webNavigation',
    ],
    host_permissions: ['<all_urls>'],
    icons: {
      '16': 'icon/icon-16.png',
      '32': 'icon/icon-32.png',
      '48': 'icon/icon-48.png',
      '128': 'icon/icon-128.png',
    },
  },
});
