import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.boataccounting.app',
  appName: 'บัญชีเรือ',
  webDir: 'dist',
  android: {
    allowMixedContent: true,
  },
};

export default config;
