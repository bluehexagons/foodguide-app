const assert = require('node:assert/strict');
const { createReadStream } = require('node:fs');
const { mkdir, mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { createRequire } = require('node:module');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pipeline } = require('node:stream/promises');
const { test } = require('node:test');
const { create } = require('node-tar8');

test('node-gyp can extract headers from a file and from a download stream', async () => {
  const { extract } = createRequire(require.resolve('node-gyp/package.json'))('tar');
  const root = await mkdtemp(join(tmpdir(), 'foodguide-headers-'));
  try {
    const source = join(root, 'headers');
    const archive = join(root, 'headers.tar.gz');
    await mkdir(source);
    await writeFile(join(source, 'node.h'), '// header\n');
    await writeFile(join(source, 'README.md'), 'Ignored\n');
    await create({ cwd: root, file: archive, gzip: true }, ['headers']);

    const options = { strip: 1, filter: path => path.endsWith('.h') };
    const local = join(root, 'local');
    const streamed = join(root, 'streamed');
    await mkdir(local);
    await mkdir(streamed);
    await extract({ ...options, file: archive, cwd: local });
    await pipeline(createReadStream(archive), extract({ ...options, cwd: streamed }));

    for (const target of [local, streamed]) {
      assert.equal(await readFile(join(target, 'node.h'), 'utf8'), '// header\n');
      await assert.rejects(readFile(join(target, 'README.md')), { code: 'ENOENT' });
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
