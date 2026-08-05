import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'ScreenTime Guard',
    description: 'Batasi waktu kunjungan website harian. Reset 00:00 lokal.',
    version: '0.1.0',
    browser_specific_settings: {
      gecko: {
        id: 'screentime-guard@localhost',
        strict_min_version: '115.0',
      },
    },
    permissions: [
      'storage',
      'tabs',
      'windows',
      'idle',
      'alarms',
      'notifications',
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
