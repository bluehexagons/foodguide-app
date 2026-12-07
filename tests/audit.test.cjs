const assert = require('node:assert/strict');
const { test } = require('node:test');

const knownAdvisory = {
  dependency: 'glob',
  url: 'https://github.com/advisories/GHSA-c6wh-w8c3-cv3g',
};

test('the full desktop audit allows only the reviewed legacy maker advisory', async () => {
  const { hasOnlyKnownAdvisory } = await import('../tools/audit.mjs');
  const known = {
    glob: {
      severity: 'moderate',
      nodes: ['node_modules/electron-installer-common/node_modules/glob'],
      via: [knownAdvisory],
    },
    'electron-installer-common': { severity: 'moderate', via: ['glob'] },
    'electron-installer-debian': { severity: 'moderate', via: ['electron-installer-common'] },
  };
  assert(hasOnlyKnownAdvisory(known));
  assert(!hasOnlyKnownAdvisory({}));
  assert(!hasOnlyKnownAdvisory({ ...known, other: { severity: 'moderate', via: ['glob'] } }));
  assert(!hasOnlyKnownAdvisory({ ...known, glob: { ...known.glob, severity: 'high' } }));
  assert(
    !hasOnlyKnownAdvisory({ ...known, glob: { ...known.glob, nodes: ['node_modules/glob'] } }),
  );
  assert(
    !hasOnlyKnownAdvisory({
      ...known,
      glob: { ...known.glob, via: [knownAdvisory, { ...knownAdvisory, url: 'other-advisory' }] },
    }),
  );
});
