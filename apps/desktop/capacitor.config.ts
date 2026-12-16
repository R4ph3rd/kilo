import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'fr.kilo.caisse',
  appName: 'Kilo',
  webDir: 'dist',
  server: {
    // Plain-HTTP store server on the LAN (pilot decision): origin http://localhost.
    androidScheme: 'http',
    cleartext: true,
  },
};

export default config;
