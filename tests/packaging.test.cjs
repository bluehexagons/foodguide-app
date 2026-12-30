const assert = require('node:assert/strict');
const { mkdir, mkdtemp, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

// The sheet name includes the first 16 hex digits of the fixture's SHA-256.
const sheet = 'img/sprites/sheet-0-f60923cc6c9f99b1.webp';
const fixtureFiles = {
  'package.json': '{}',
  'dist/index.cjs': '',
  'dist/build-info.json': '{"commit":"unknown"}',
  'app/foodguide/html/version.js': '',
  'dist/lib/navigation.cjs': '',
  'dist/lib/updates.cjs': '',
  'dist/lib/window-layout.cjs': '',
  LICENSE: '',
  'app/foodguide/LICENSE': '',
  'app/foodguide/html/index.htm': '',
  'app/foodguide/html/index.html': '',
  'app/foodguide/html/icon.png': '',
  'app/foodguide/html/img/pwa/icon-192.png': '',
  'app/foodguide/html/img/pwa/icon-512.png': '',
  'app/foodguide/html/manifest.webmanifest': '',
  'app/foodguide/html/style/main.css': `@import url('header.css'); @import url('dialogs.css');`,
  'app/foodguide/html/style/header.css': `body { mask: url('../img/foodguide.svg'); }`,
  'app/foodguide/html/style/dialogs.css': '',
  'app/foodguide/html/img/foodguide.svg': '<svg/>',
  'app/foodguide/html/style/accessibility.css': '',
  'app/foodguide/html/foodguide.js': "export * from './food.js'; import './locales/index.js';",
  'app/foodguide/html/entry-redirect.js': '',
  'app/foodguide/html/offline.js': '',
  'app/foodguide/html/legacy-browser-warning.js': '',
  'app/foodguide/html/food.js': `import './collection.js'; import './preferences.js';
const example = "import './example-only.js'";`,
  'app/foodguide/html/collection.js': "import './food.js';", // Module cycles are valid.
  'app/foodguide/html/preferences.js': '',
  'app/foodguide/html/locales/index.js': "import './es.js';",
  'app/foodguide/html/locales/es.js': "import '../food.js';",
  'app/foodguide/html/img/carrot.png': '',
  [`app/foodguide/html/${sheet}`]: 'sprite fixture',
  'app/foodguide/html/img/sprites/sprites.json': JSON.stringify({
    cellSize: 64,
    columns: 1,
    rows: [1],
    sheets: [sheet],
    images: { 'img/carrot.png': { sheet: 0, col: 0, row: 0 } },
  }),
};

async function createArchive(t, { omit, extra, platform = 'linux' } = {}) {
  const { createPackage } = await import('@electron/asar');
  const directory = await mkdtemp(path.join(tmpdir(), 'foodguide-archive-'));
  t.after(() => rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const source = path.join(directory, 'source');
  for (const [filename, contents] of Object.entries({ ...fixtureFiles, ...extra })) {
    if (filename === omit) {
      continue;
    }
    const target = path.join(source, filename);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, contents);
  }
  const resources =
    platform === 'darwin'
      ? path.join(directory, 'foodguide-app.app/Contents/Resources')
      : path.join(directory, 'resources');
  await mkdir(resources, { recursive: true });
  await createPackage(source, path.join(resources, 'app.asar'));
  return directory;
}

for (const platform of ['linux', 'darwin']) {
  test(`package verification accepts complete ${platform} archives`, async t => {
    const { verifyPackage } = await import('../dist/scripts/verify-package.mjs');
    verifyPackage(await createArchive(t, { platform }), platform);
  });
}

for (const filename of ['foodguide.js', 'collection.js', 'locales/es.js', 'offline.js']) {
  test(`package verification rejects a missing compiled ${filename}`, async t => {
    const { verifyPackage } = await import('../dist/scripts/verify-package.mjs');
    const output = await createArchive(t, { omit: `app/foodguide/html/${filename}` });
    assert.throws(() => verifyPackage(output, 'linux'), /Missing packaged module/);
  });
}

for (const filename of ['package.json', 'dist/build-info.json', 'app/foodguide/html/version.js']) {
  test(`package verification rejects missing ${filename}`, async t => {
    const { verifyPackage } = await import('../dist/scripts/verify-package.mjs');
    const output = await createArchive(t, { omit: filename });
    assert.throws(() => verifyPackage(output, 'linux'), /Missing packaged file/);
  });
}

test('package verification rejects missing sprite sheets', async t => {
  const { verifyPackage } = await import('../dist/scripts/verify-package.mjs');
  const output = await createArchive(t, { omit: `app/foodguide/html/${sheet}` });
  assert.throws(() => verifyPackage(output, 'linux'), /Missing sprite sheet/);
});

test('package verification rejects stale sprite sheet contents', async t => {
  const { verifyPackage } = await import('../dist/scripts/verify-package.mjs');
  const output = await createArchive(t, { extra: { [`app/foodguide/html/${sheet}`]: 'stale' } });
  assert.throws(() => verifyPackage(output, 'linux'), /Incorrect sprite sheet fingerprint/);
});

test('package verification rejects a missing individual fallback icon', async t => {
  const { verifyPackage } = await import('../dist/scripts/verify-package.mjs');
  const output = await createArchive(t, { omit: 'app/foodguide/html/img/carrot.png' });
  assert.throws(() => verifyPackage(output, 'linux'), /Missing fallback icon/);
});

test('package verification rejects a missing accessibility stylesheet', async t => {
  const { verifyPackage } = await import('../dist/scripts/verify-package.mjs');
  const output = await createArchive(t, { omit: 'app/foodguide/html/style/accessibility.css' });
  assert.throws(
    () => verifyPackage(output, 'linux'),
    /Missing packaged file: .*accessibility\.css/,
  );
});

for (const filename of ['food.d.ts', 'food.ts', 'food.js.map', 'sw.js']) {
  test(`package verification rejects leaked ${filename}`, async t => {
    const { verifyPackage } = await import('../dist/scripts/verify-package.mjs');
    const output = await createArchive(t, { extra: { [`app/foodguide/html/${filename}`]: '' } });
    assert.throws(() => verifyPackage(output, 'linux'), /leaked into the packaged app/);
  });
}

for (const filename of ['style/dialogs.css', 'img/foodguide.svg']) {
  test(`package verification rejects a missing style asset ${filename}`, async t => {
    const { verifyPackage } = await import('../dist/scripts/verify-package.mjs');
    const output = await createArchive(t, { omit: `app/foodguide/html/${filename}` });
    assert.throws(() => verifyPackage(output, 'linux'), /Missing packaged asset/);
  });
}
