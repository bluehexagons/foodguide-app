import { parseSpriteManifest } from '../../app/foodguide/html/utils.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { extractFile, listPackage } from '@electron/asar';
import { parse } from 'es-module-lexer/js';

export function verifyPackage(outputPath: string, platform: string) {
  const resources =
    platform === 'darwin'
      ? path.join(outputPath, 'foodguide-app.app/Contents/Resources')
      : path.join(outputPath, 'resources');
  const archive = path.join(resources, 'app.asar');
  const files = listPackage(archive, { isPack: false }).map(file => file.replaceAll('\\', '/'));
  const packagedFiles = new Set(files);
  for (const file of [
    '/package.json',
    '/dist/index.cjs',
    '/dist/build-info.json',
    '/app/foodguide/html/version.js',
    '/dist/lib/navigation.cjs',
    '/dist/lib/updates.cjs',
    '/dist/lib/window-layout.cjs',
    '/LICENSE',
    '/app/foodguide/LICENSE',
    '/app/foodguide/html/index.htm',
    '/app/foodguide/html/index.html',
    '/app/foodguide/html/style/main.css',
    '/app/foodguide/html/style/accessibility.css',
    '/app/foodguide/html/icon.png',
    '/app/foodguide/html/img/pwa/icon-192.png',
    '/app/foodguide/html/img/pwa/icon-512.png',
    '/app/foodguide/html/manifest.webmanifest',
  ]) {
    assert(packagedFiles.has(file), `Missing packaged file: ${file}`);
  }
  assert(
    !packagedFiles.has('/app/foodguide/html/sw.js'),
    'Web service worker leaked into the packaged app',
  );
  assert(
    !files.some(file => /\/(?:\.git|test|tests|scripts|\.github)(?:\/|$)/.test(file)),
    'Development files leaked into the packaged app',
  );
  assert(
    !files.some(file => file.startsWith('/app/foodguide/node_modules/')),
    'The guide development dependencies must not ship',
  );
  assert(
    !files.some(
      file =>
        /\.(?:[cm]?tsx?|map)$/.test(file) ||
        file.startsWith('/src/') ||
        file.startsWith('/electron-builder.'),
    ),
    'TypeScript sources, declarations, or build configuration leaked into the packaged app',
  );

  // Check the compiled browser modules inside the archive, including nested imports
  // and re-exports. Reading the checkout would miss files excluded during packaging.
  const visited = new Set<string>();
  const verifyModule = (filename: string) => {
    assert(packagedFiles.has(filename), `Missing packaged module: ${filename}`);
    if (visited.has(filename)) {
      return;
    }
    visited.add(filename);
    const source = extractFile(archive, path.normalize(filename.slice(1))).toString('utf8');
    for (const { specifier } of parse(source, filename)[0]) {
      if (specifier?.startsWith('.')) {
        verifyModule(path.posix.join(path.posix.dirname(filename), specifier));
      }
    }
  };
  verifyModule('/app/foodguide/html/version.js');
  verifyModule('/app/foodguide/html/foodguide.js');
  verifyModule('/app/foodguide/html/entry-redirect.js');
  verifyModule('/app/foodguide/html/offline.js');
  verifyModule('/app/foodguide/html/legacy-browser-warning.js');

  const visitedStyles = new Set<string>();
  const verifyStyle = (filename: string) => {
    assert(packagedFiles.has(filename), `Missing packaged asset: ${filename}`);
    if (visitedStyles.has(filename)) {
      return;
    }
    visitedStyles.add(filename);
    const source = extractFile(archive, path.normalize(filename.slice(1))).toString('utf8');
    for (const [, reference] of source.matchAll(/url\(\s*['"]?([^'"()\s]+)['"]?\s*\)/g)) {
      if (/^(?:data:|https?:|#)/.test(reference)) {
        continue;
      }
      const asset = path.posix.join(path.posix.dirname(filename), reference.split(/[?#]/)[0]);
      assert(packagedFiles.has(asset), `Missing packaged asset: ${asset}`);
      if (asset.endsWith('.css')) {
        verifyStyle(asset);
      }
    }
  };
  verifyStyle('/app/foodguide/html/style/main.css');

  const guideRoot = 'app/foodguide/html/';
  const manifest = parseSpriteManifest(
    JSON.parse(
      extractFile(archive, path.join(guideRoot, 'img', 'sprites', 'sprites.json')).toString('utf8'),
    ),
  );
  const images = Object.keys(manifest.images);
  assert(images.length > 0, 'The sprite manifest is empty');
  for (const image of images) {
    assert(packagedFiles.has(`/${guideRoot}${image}`), `Missing fallback icon: ${image}`);
  }
  for (const sheet of manifest.sheets) {
    assert(packagedFiles.has(`/${guideRoot}${sheet}`), `Missing sprite sheet: ${sheet}`);
    const fingerprint = sheet.match(/-([a-f0-9]{16})\.webp$/)?.[1];
    if (fingerprint) {
      const bytes = extractFile(archive, path.join(guideRoot, sheet));
      const digest = createHash('sha256').update(bytes).digest('hex');
      assert(digest.startsWith(fingerprint), `Incorrect sprite sheet fingerprint: ${sheet}`);
    }
  }
  console.log(`Verified packaged guide assets in ${archive}`);
}

export default function verifyAfterPack({
  appOutDir,
  electronPlatformName,
}: {
  appOutDir: string;
  electronPlatformName: string;
}) {
  verifyPackage(appOutDir, electronPlatformName);
}
