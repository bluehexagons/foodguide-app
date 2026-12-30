const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { test } = require('node:test');
const { pathToFileURL } = require('node:url');
const vm = require('node:vm');
const {
  bundledGuideLink,
  isExternalUrl,
  isGuideUrl,
  shareGuideUrl,
} = require('../dist/lib/navigation.cjs');

const root = path.resolve(__dirname, '..');
const entryUrl = pathToFileURL(path.join(root, 'app/foodguide/html/index.html')).href;

async function startWrapper({
  platform = 'linux',
  load = async () => {},
  projectRoot = root,
  singleInstance = true,
  clipboardText = '',
  fetch = async () => {
    throw new Error('offline');
  },
} = {}) {
  const calls = {
    windows: [],
    external: [],
    clipboard: [],
    messages: [],
    errors: [],
    quit: 0,
    ready: 0,
    exit: [],
  };
  const app = Object.assign(new EventEmitter(), {
    getVersion: () => '1.2.7-app.0',
    getPath: () => path.join(root, 'dist', 'wrapper-test-profile'),
    setAppUserModelId: id => {
      calls.appId = id;
    },
    quit: () => calls.quit++,
    exit: code => calls.exit.push(code),
    requestSingleInstanceLock: () => singleInstance,
    isReady: () => true,
    whenReady: () => {
      calls.ready++;
      return Promise.resolve();
    },
  });
  class BrowserWindow extends EventEmitter {
    constructor(options) {
      super();
      this.options = options;
      this.webContents = new EventEmitter();
      this.webContents.mainFrame = { isDestroyed: () => false, detached: false };
      this.webContents.setWindowOpenHandler = handler => {
        this.openHandler = handler;
      };
      this.webContents.executeJavaScript = () => Promise.resolve();
      this.webContents.getURL = () => this.url;
      this.webContents.insertCSS = () => Promise.resolve();
      this.zoomLimits = [];
      this.webContents.setVisualZoomLevelLimits = (min, max) => {
        this.zoomLimits.push([min, max]);
        return Promise.resolve();
      };
      calls.windows.push(this);
    }
    static getAllWindows() {
      return calls.windows;
    }
    static getFocusedWindow() {
      return calls.windows.find(win => win.focused);
    }
    isMinimized() {
      return this.minimized === true;
    }
    restore() {
      this.minimized = false;
      this.restored = true;
    }
    focus() {
      this.focused = true;
    }
    show() {
      this.visible = true;
    }
    isVisible() {
      return this.visible === true;
    }
    loadURL(url) {
      this.url = url;
      return load(this);
    }
    isDestroyed() {
      return !calls.windows.includes(this);
    }
    destroy() {
      calls.windows.splice(calls.windows.indexOf(this), 1);
      this.emit('closed');
    }
  }
  const electron = {
    app,
    BrowserWindow,
    Menu: {
      buildFromTemplate: template => template,
      setApplicationMenu: menu => {
        calls.menu = menu;
      },
    },
    clipboard: {
      readText: async () => clipboardText,
      writeText: async text => calls.clipboard.push(text),
    },
    dialog: {
      showMessageBox: async (...args) => {
        calls.messages.push(args.at(-1));
        return { response: 0 };
      },
    },
    net: { fetch },
    screen: { getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }) },
    shell: {
      openExternal: url => {
        calls.external.push(url);
        return Promise.resolve();
      },
    },
  };
  const entry = path.join(root, 'dist/index.cjs');
  const requireFromWrapper = createRequire(entry);
  const mockedModules = {
    electron,
    'node:fs': { readFileSync: file => readFileSync(path.join(root, 'dist', path.basename(file))) },
  };
  vm.runInNewContext(readFileSync(entry, 'utf8'), {
    require: name =>
      Object.hasOwn(mockedModules, name) ? mockedModules[name] : requireFromWrapper(name),
    __dirname: path.join(projectRoot, 'dist'),
    exports: {},
    process: { platform, arch: 'x64' },
    console: { error: message => calls.errors.push(message) },
  });
  await new Promise(resolve => setImmediate(resolve));
  return { app, calls };
}

test('a second launch quits without starting another app process or window', async () => {
  const { calls } = await startWrapper({ singleInstance: false });
  assert.equal(calls.quit, 1);
  assert.equal(calls.ready, 0);
  assert.equal(calls.windows.length, 0);
});

test('launching again restores and focuses the existing window', async () => {
  const { app, calls } = await startWrapper();
  const win = calls.windows[0];
  win.minimized = true;
  app.emit('second-instance');
  assert.equal(calls.windows.length, 1);
  assert.equal(win.restored, true);
  assert.equal(win.focused, true);
});

test('launching again reopens a window when the macOS app is still running without one', async () => {
  const { app, calls } = await startWrapper({ platform: 'darwin' });
  calls.windows.length = 0;
  app.emit('window-all-closed');
  assert.equal(calls.quit, 0);
  app.emit('second-instance');
  assert.equal(calls.windows.length, 1);
  assert.equal(calls.windows[0].url, entryUrl);
  app.emit('second-instance');
  assert.equal(calls.windows.length, 1);
  assert.equal(calls.windows[0].focused, true);
});

test('the guide opens in a sandbox with native zoom controls and pinch zoom after each load', async () => {
  const { calls } = await startWrapper();
  const win = calls.windows[0];
  assert.equal(calls.windows.length, 1);
  assert.equal(win.options.webPreferences.contextIsolation, true);
  assert.equal(win.options.webPreferences.sandbox, true);
  assert.equal(win.options.webPreferences.nodeIntegration, false);
  assert.equal(win.options.icon, path.join(root, 'app/foodguide/html/icon.png'));
  const zoomMenu = calls.menu.find(item => item.role === 'viewMenu');
  assert.deepEqual(
    Array.from(zoomMenu.submenu.slice(0, 5), item => item.role),
    ['reload', undefined, 'resetZoom', 'zoomIn', 'zoomOut'],
  );
  assert.deepEqual(win.zoomLimits, []);
  win.webContents.emit('did-finish-load');
  win.webContents.emit('did-finish-load');
  assert.deepEqual(win.zoomLimits, [
    [1, 5],
    [1, 5],
  ]);
  assert.equal(win.visible, undefined);
  win.emit('ready-to-show');
  assert.equal(win.visible, true);
});

test('only the current, open frame reports failures during window setup', async () => {
  const { calls } = await startWrapper();
  const [win] = calls.windows;
  const contents = win.webContents;
  contents.executeJavaScript = contents.setVisualZoomLevelLimits = async () => {
    throw new Error('setup failed');
  };
  contents.emit('did-finish-load');
  contents.mainFrame.detached = true;
  contents.mainFrame = { isDestroyed: () => false, detached: false };
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls.errors, []);

  contents.emit('did-finish-load');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls.errors.sort(), [
    'Unable to display the desktop version:',
    'Unable to enable pinch zoom:',
  ]);

  contents.emit('did-finish-load');
  win.emit('close');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.errors.length, 2);
});

test('only the guide entry and its anchors are allowed as local destinations', () => {
  assert(isGuideUrl(entryUrl, entryUrl));
  assert(isGuideUrl(`${entryUrl}#recipes`, entryUrl));
  for (const url of [
    'file:///etc/passwd',
    `${entryUrl}?unexpected=1`,
    'https://example.com',
    'bad url',
  ]) {
    assert.equal(isGuideUrl(url, entryUrl), false, url);
  }
});

test('navigation and popups cannot load unrelated files or remote content', async () => {
  const { calls } = await startWrapper();
  const win = calls.windows[0];
  for (const eventName of ['will-navigate', 'will-redirect']) {
    for (const url of ['file:///etc/passwd', 'https://example.com/', 'javascript:alert(1)']) {
      let prevented = false;
      win.webContents.emit(eventName, {
        url,
        preventDefault: () => {
          prevented = true;
        },
      });
      assert(prevented);
    }
    win.webContents.emit(eventName, {
      url: entryUrl,
      preventDefault: () => assert.fail('Guide link blocked'),
    });
  }
  assert.equal(win.openHandler({ url: 'https://example.com/' }).action, 'deny');
  assert.equal(win.openHandler({ url: 'file:///etc/passwd' }).action, 'deny');
  assert.deepEqual(calls.external, Array(3).fill('https://example.com/'));
});

test('only credential-free HTTPS URLs can open in the system browser', () => {
  assert(isExternalUrl('https://example.com/path#anchor'));
  for (const url of [
    'http://example.com',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'https://user:password@example.com',
    'https://user@example.com',
    'not a URL',
  ]) {
    assert.equal(isExternalUrl(url), false, url);
  }
});

test('macOS activation recreates a closed window and closing follows platform conventions', async () => {
  for (const platform of ['linux', 'win32', 'darwin']) {
    const { app, calls } = await startWrapper({ platform });
    assert.equal(
      calls.menu.some(item => item.role === 'appMenu'),
      platform === 'darwin',
    );
    assert.equal(
      calls.appId,
      platform === 'win32' ? 'com.squirrel.foodguide_app.foodguide-app' : undefined,
    );
    const fileMenu = calls.menu.find(item => item.role === 'fileMenu');
    assert(fileMenu.submenu.some(item => item.role === 'close'));
    assert.equal(
      fileMenu.submenu.some(item => item.role === 'quit'),
      platform !== 'darwin',
    );
    app.emit('activate');
    assert.equal(calls.windows.length, 1);
    calls.windows.length = 0;
    app.emit('activate');
    assert.equal(calls.windows.length, 1);
    app.emit('window-all-closed');
    assert.equal(calls.quit, platform === 'darwin' ? 0 : 1);
  }
});

test('a missing guide exits with a failure instead of leaving an empty window', async () => {
  const { calls } = await startWrapper({
    load: async () => {
      throw new Error('missing guide');
    },
  });
  assert.deepEqual(calls.exit, [1]);
});

test('a failed or canceled comparison window leaves the original open', async () => {
  const pending = [];
  const { calls } = await startWrapper({
    load: win =>
      win.url === entryUrl ? Promise.resolve() : new Promise((_, reject) => pending.push(reject)),
  });
  const [source] = calls.windows;
  source.openHandler({ url: `${entryUrl}#recipes` });
  source.openHandler({ url: `${entryUrl}#discovery` });
  calls.windows[2].destroy();
  pending[1](new Error('canceled'));
  pending[0](new Error('unable to open comparison'));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls.windows, [source]);
  assert.deepEqual(calls.exit, []);
});

test('startup preserves literal percent escapes in the installation path', async () => {
  const projectRoot = path.join(root, 'Food%20Guide');
  const { calls } = await startWrapper({ projectRoot });
  assert.equal(
    calls.windows[0].url,
    pathToFileURL(path.join(projectRoot, 'app/foodguide/html/index.html')).href,
  );
  assert.match(calls.windows[0].url, /Food%2520Guide/);
});

test('guide links and the New Window menu create independent sandboxed guide windows', async () => {
  const { calls } = await startWrapper();
  const source = calls.windows[0];
  const destination = `${entryUrl}#discovery?game=together&inventory=carrot%40together`;
  assert.equal(source.openHandler({ url: destination }).action, 'deny');
  assert.equal(calls.windows.length, 2);
  const linked = calls.windows[1];
  assert.equal(linked.url, destination);
  assert.equal(linked.options.webPreferences.sandbox, true);
  assert.equal(linked.options.webPreferences.nodeIntegration, false);
  const newWindow = calls.menu
    .find(item => item.role === 'fileMenu')
    .submenu.find(item => item.id === 'new-window');
  assert.equal(newWindow.accelerator, 'CmdOrCtrl+N');
  newWindow.click();
  assert.equal(calls.windows.length, 3);
  assert.equal(calls.windows[2].url, entryUrl);
  assert.deepEqual(calls.external, []);
});

test('Copy Link shares the current section through the web guide and never exposes local files', async () => {
  const { calls } = await startWrapper();
  const copy = calls.menu
    .find(item => item.role === 'fileMenu')
    .submenu.find(item => item.id === 'copy-guide-link');
  const hash = '#simulator?game=together&ingredients=meat%40together';
  const webUrl = `https://foodguide.bluehexagons.com/${hash}`;
  assert.equal(shareGuideUrl(`${entryUrl}${hash}`, entryUrl), webUrl);
  assert.equal(shareGuideUrl('file:///etc/passwd#about', entryUrl), null);
  assert.equal(shareGuideUrl(`${entryUrl}?unexpected=1`, entryUrl), null);
  calls.windows[0].webContents.getURL = () => `${entryUrl}${hash}`;
  copy.click(undefined, calls.windows[0]);
  assert.deepEqual(calls.clipboard, [webUrl]);
  assert.doesNotThrow(() => copy.click(undefined, undefined));
  calls.windows[0].webContents.getURL = () => 'file:///etc/passwd';
  copy.click(undefined, calls.windows[0]);
  assert.deepEqual(calls.clipboard, [webUrl]);
});

test('links shared by every official guide site open the same offline snapshot', async () => {
  const { formatShareUrl } = await import('../app/foodguide/html/share-link.js');
  const route = {
    tab: 'simulator',
    selection: { version: 'together', character: 'warly' },
    ingredients: ['carrot@together', 'meat@together'],
  };
  const choices = { destination: 'current', section: true, selection: true, snapshot: true };
  for (const site of [
    'https://foodguide.bluehexagons.com/',
    'https://bluehexagons.com/foodguide/',
    'https://bluehexagons.github.io/foodguide/',
  ]) {
    const shared = formatShareUrl(site, route, choices);
    const { hash } = new URL(shared);
    assert.match(hash, /ingredients=carrot%40together%2Cmeat%40together/);
    assert.equal(bundledGuideLink(shared, entryUrl), entryUrl + hash);
    assert.equal(bundledGuideLink(site + 'index.htm' + hash, entryUrl), entryUrl + hash);
  }
});

test('Open Food Guide Link opens a bundled copy of the shared route', async () => {
  const fragment = '#discovery?game=together&inventory=carrot%40together';
  const { calls } = await startWrapper({
    clipboardText: ` https://bluehexagons.github.io/foodguide/index.html${fragment} `,
  });
  const file = calls.menu.find(item => item.role === 'fileMenu');
  const open = file.submenu.find(item => item.id === 'open-guide-link');
  open.click(undefined, calls.windows[0]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.windows[1].url, `${entryUrl}${fragment}`);
  assert.deepEqual(calls.external, []);
  for (const link of [
    'https://example.com/',
    'https://foodguide.bluehexagons.com/other',
    'https://bluehexagons.com/',
    'https://bluehexagons.com/foodguide/other',
    'https://bluehexagons.com/foodguide/?other=1',
    'https://user@bluehexagons.com/foodguide/',
    'https://bluehexagons.com.example.org/foodguide/',
    'http://bluehexagons.com/foodguide/',
    'http://foodguide.bluehexagons.com/',
    'word',
  ]) {
    assert.equal(bundledGuideLink(link, entryUrl), null);
  }
});

test('the companion snapshots the pot and focuses the existing companion on repeat', async () => {
  const { calls } = await startWrapper();
  const [source] = calls.windows;
  source.webContents.executeJavaScript = async () => ({
    simulator: `${entryUrl}#simulator?game=together`,
    ingredients: ['berries@together', '', 'berries@together', 'meat@together'],
  });
  const view = calls.menu.find(item => item.role === 'viewMenu');
  const open = view.submenu.find(item => item.id === 'companion-window');
  open.click(undefined, source);
  open.click(undefined, source);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.windows.length, 2);
  const companion = calls.windows[1];
  assert.equal(
    companion.url,
    `${entryUrl}#simulator?game=together&ingredients=berries%40together%2C%2Cberries%40together%2Cmeat%40together`,
  );
  assert.equal(companion.options.alwaysOnTop, true);
  assert.equal(companion.options.webPreferences.sandbox, true);
  open.click(undefined, source);
  assert.equal(companion.focused, true);
  assert.equal(calls.windows.length, 2);
});

test('Check for Updates reports an offline request without opening a download', async () => {
  const { calls } = await startWrapper();
  const help = calls.menu.find(item => item.role === 'help');
  help.submenu[0].click(undefined, calls.windows[0]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.messages[0].message, 'Couldn’t check for updates');
  assert.deepEqual(calls.external, []);
});

test('Check for Updates offers a matching download and coalesces duplicate requests', async () => {
  let requests = 0;
  const { calls } = await startWrapper({
    fetch: async () => {
      requests++;
      return Response.json({
        tag_name: 'v1.2.7-app.1',
        draft: false,
        prerelease: false,
        assets: [{ name: 'foodguide-app-1.2.7-app.1-x64.AppImage' }],
      });
    },
  });
  const help = calls.menu.find(item => item.role === 'help');
  help.submenu[0].click(undefined, calls.windows[0]);
  help.submenu[0].click(undefined, calls.windows[0]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests, 1);
  assert.equal(calls.messages[0].buttons.join(','), 'Download AppImage,Release Notes,Later');
  assert.deepEqual(calls.external, [
    'https://github.com/bluehexagons/foodguide-app/releases/download/v1.2.7-app.1/foodguide-app-1.2.7-app.1-x64.AppImage',
  ]);
});
