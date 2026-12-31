import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.step11kk.mood',
  appName: 'Step11kk Mood',
  webDir: 'dist',
  android: {
    backgroundColor: '#0e1115',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#0e1115',
    },
  },
};

export default config;
