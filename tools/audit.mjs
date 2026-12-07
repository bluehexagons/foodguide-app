import { spawnSync } from 'node:child_process';

const knownAdvisory = 'https://github.com/advisories/GHSA-c6wh-w8c3-cv3g';
const legacyGlobPaths = new Set([
  'node_modules/electron-installer-common/node_modules/glob',
  'node_modules/electron-winstaller/node_modules/glob',
  'node_modules/rimraf/node_modules/glob',
]);
const legacyPackagingDependencies = new Map([
  ['@electron-forge/maker-deb', ['electron-installer-debian']],
  ['@electron-forge/maker-squirrel', ['electron-winstaller']],
  ['@electron/asar', ['glob']],
  ['electron-installer-common', ['@electron/asar', 'glob']],
  ['electron-installer-debian', ['electron-installer-common']],
  ['electron-winstaller', ['@electron/asar', 'temp']],
  ['rimraf', ['glob']],
  ['temp', ['rimraf']],
]);

export function hasOnlyKnownAdvisory(vulnerabilities) {
  return (
    Boolean(vulnerabilities?.glob) &&
    Object.entries(vulnerabilities).every(([name, { severity, nodes, via }]) => {
      if (severity !== 'moderate' || !via?.length) {
        return false;
      }
      if (name === 'glob') {
        return (
          nodes?.length > 0 &&
          nodes.every(node => legacyGlobPaths.has(node)) &&
          via.every(cause => cause?.dependency === 'glob' && cause.url === knownAdvisory)
        );
      }
      const dependencies = legacyPackagingDependencies.get(name);
      return via.every(
        cause => dependencies?.includes(cause) && Object.hasOwn(vulnerabilities, cause),
      );
    })
  );
}

if (import.meta.main) {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, 'audit', '--json'], {
    encoding: 'utf8',
  });
  if (result.error) {
    throw result.error;
  }
  const report = JSON.parse(result.stdout);
  if (result.status === 0) {
    console.log('Full desktop audit found no vulnerabilities.');
  } else if (result.status === 1 && !report.error && hasOnlyKnownAdvisory(report.vulnerabilities)) {
    console.warn(`Known advisory in desktop build tooling with no upstream fix: ${knownAdvisory}`);
  } else {
    console.error(result.stderr + result.stdout);
    process.exitCode = result.status || 1;
  }
}
