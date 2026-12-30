import metadata from './package.json' with { type: 'json' };

export default {
  appId: 'com.squirrel.foodguide_app.foodguide-app',
  directories: { buildResources: '.generated', output: 'out/packages' },
  fileOptions: {
    files: [
      'dist/index.cjs',
      'dist/build-info.json',
      'dist/lib/navigation.cjs',
      'dist/lib/updates.cjs',
      'dist/lib/window-layout.cjs',
      'LICENSE',
      'app/foodguide/LICENSE',
      'app/foodguide/html/**',
      // Browser tests generate this worker locally. The file-based app never registers it.
      '!app/foodguide/html/sw.js',
      '!**/*.{ts,mts,cts,tsx,map}',
      '!**/{test,tests,scripts,.git,.github}/**',
    ],
  },
  afterPack: 'dist/scripts/verify-package.mjs',
  electronFuses: {
    runAsNode: false,
    enableCookieEncryption: true,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
  },
  publish: null,
  nativeModules: { npmRebuild: false },
  win: {
    icon: '.generated/icon.ico',
    target: ['nsis', 'zip'],
    artifactName: '${name}-win32-${arch}-${version}.${ext}',
  },
  nsis: {
    include: 'tools/installer.nsh',
    artifactName: '${name}-${version}.Setup.${ext}',
    shortcutName: 'foodguide-app',
    installerIcon: '.generated/icon.ico',
    deleteAppDataOnUninstall: false,
  },
  mac: { icon: '.generated/icon.icns', target: ['dmg'] },
  linux: {
    icon: 'app/foodguide/html/icon.png',
    target: ['AppImage', 'deb'],
    maintainer: 'bluehexagons <bluehexagons@users.noreply.github.com>',
    category: 'Game',
    artifactName: '${name}-${version}-${arch}.${ext}',
  },
  deb: {
    artifactName: '${name}_${version}_${arch}.${ext}',
    // Keep the published Debian version order for existing installations.
    fpm: ['--version', metadata.version],
  },
};
