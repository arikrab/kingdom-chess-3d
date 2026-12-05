import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor wraps the built Vite app (dist/) in native iOS / Android shells.
 * The game itself is unchanged — same DOM/CSS-3D UI, same pure-TS engine.
 */
const config: CapacitorConfig = {
  appId: 'com.arikrab.kingdoms',
  appName: 'Kingdoms',
  webDir: 'dist',
  server: {
    // Serve app assets over https://localhost on Android (secure context).
    androidScheme: 'https',
  },
  ios: {
    // Full-screen game: do not let the web view add scroll insets.
    contentInset: 'never',
    preferredContentMode: 'mobile',
  },
  android: {
    // Dev: the app is served from https://localhost but the local game server
    // speaks plain http on the LAN, so allow mixed content while developing.
    allowMixedContent: true,
    backgroundColor: '#060a14',
  },
  plugins: {
    // Applies proper insets for Android 15+ edge-to-edge (targetSdk 36).
    EdgeToEdge: {
      statusBarColor: '#060a14',
      navigationBarColor: '#060a14',
    },
  },
};

export default config;
