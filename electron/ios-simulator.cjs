const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { clipboard, nativeImage } = require('electron');
const execFileAsync = promisify(execFile);

function resolveHidBinary() {
  const candidates = [
    path.join(__dirname, 'bin', 'aven-sim-hid').replace('app.asar', 'app.asar.unpacked'),
    path.join(__dirname, 'bin', 'aven-sim-hid'),
  ];
  for (const p of candidates) {
    if (fsSync.existsSync(p)) return p;
  }
  return null;
}

class NativeSimHid {
  constructor() {
    this.proc = null;
    this.buf = '';
    this.seq = 0;
    this.pending = new Map();
    this.readyPromise = null;
  }

  ensure() {
    if (this.proc && !this.proc.killed && this.proc.exitCode === null) {
      return this.readyPromise;
    }
    const bin = resolveHidBinary();
    if (!bin) return Promise.reject(Error('Binaire aven-sim-hid introuvable.'));
    this.readyPromise = new Promise((resolve, reject) => {
      const child = spawn(bin, [], { stdio: ['pipe', 'pipe', 'pipe'] });
      this.proc = child;
      this.buf = '';
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          child.kill();
          reject(Error('Initialisation HID simulateur expirée.'));
        }
      }, 6000);
      child.on('error', error => {
        if (!settled) { settled = true; clearTimeout(timer); reject(Error('Impossible de lancer le pont du simulateur : ' + error.message)); }
      });
      child.stdin.on('error', () => {
        // A closed pipe must not crash the Electron main process. The exit handler
        // rejects any outstanding requests and the next action starts a new bridge.
        if (!child.killed) child.kill();
      });

      child.stdout.on('data', chunk => {
        this.buf += chunk.toString('utf8');
        let idx;
        while ((idx = this.buf.indexOf('\n')) !== -1) {
          const line = this.buf.slice(0, idx).trim();
          this.buf = this.buf.slice(idx + 1);
          if (!line) continue;
          try {
            const msg = JSON.parse(line);
            if ('ready' in msg && !settled) {
              settled = true;
              clearTimeout(timer);
              if (msg.ready) resolve();
              else {
                reject(Error(msg.error || 'HID simulateur indisponible.'));
                child.kill();
              }
              continue;
            }
            if (msg.id && this.pending.has(msg.id)) {
              const p = this.pending.get(msg.id);
              this.pending.delete(msg.id);
              if (msg.ok === false) p.reject(Error(msg.error || 'Action du simulateur impossible.'));
              else p.resolve(msg);
            }
          } catch {}
        }
      });

      child.on('exit', () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(Error('Le pont HID simulateur s’est arrêté.'));
        }
        for (const p of this.pending.values()) p.reject(Error('Pont HID interrompu'));
        this.pending.clear();
        if (this.proc === child) this.proc = null;
      });
    });
    return this.readyPromise;
  }

  async send(payload) {
    await this.ensure();
    const id = String(++this.seq);
    const body = JSON.stringify({ ...payload, id }) + '\n';
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.pending.delete(id);
        reject(Error('Commande HID expirée'));
      }, 5000);
      this.pending.set(id, {
        resolve: msg => {
          clearTimeout(t);
          resolve(msg);
        },
        reject: err => {
          clearTimeout(t);
          reject(err);
        },
      });
      try {
        this.proc.stdin.write(body);
      } catch (e) {
        clearTimeout(t);
        this.pending.delete(id);
        reject(e);
      }
    });
  }
}

const hid = new NativeSimHid();

function formatRuntime(key) {
  const m = String(key || '').match(/SimRuntime\.([A-Za-z]+)-(\d+)-(\d+)/);
  if (!m) return String(key || '').split('.').pop() || 'iOS';
  return `${m[1]} ${m[2]}.${m[3]}`;
}

async function listDevices() {
  if (process.platform !== 'darwin') return [];
  const { stdout } = await execFileAsync('/usr/bin/xcrun', ['simctl', 'list', 'devices', 'available', '--json'], { timeout: 10000, maxBuffer: 4 * 1024 * 1024 });
  const parsed = JSON.parse(stdout);
  const out = [];
  for (const [runtimeKey, list] of Object.entries(parsed.devices || {})) {
    if (!/iOS/i.test(runtimeKey)) continue;
    const runtime = formatRuntime(runtimeKey);
    for (const d of list || []) {
      if (!d.isAvailable) continue;
      out.push({
        udid: d.udid,
        name: d.name,
        runtime,
        state: d.state,
        isBooted: d.state === 'Booted',
      });
    }
  }
  out.sort((a, b) => Number(b.isBooted) - Number(a.isBooted) || b.runtime.localeCompare(a.runtime) || a.name.localeCompare(b.name));
  return out;
}

async function resolveTargetUdid(udid) {
  if (udid && udid !== 'booted') return udid;
  const devices = await listDevices();
  const booted = devices.find(d => d.isBooted);
  if (booted) return booted.udid;
  if (devices[0]) {
    await bootDevice(devices[0].udid);
    return devices[0].udid;
  }
  throw Error('Aucun simulateur iOS disponible dans Xcode.');
}

const booting = new Map();
async function bootDevice(udid) {
  if (booting.has(udid)) return booting.get(udid);
  const task = bootDeviceOnce(udid).finally(() => booting.delete(udid));
  booting.set(udid, task);
  return task;
}
async function bootDeviceOnce(udid) {
  try {
    await execFileAsync('/usr/bin/xcrun', ['simctl', 'boot', udid], { timeout: 25000 });
  } catch (e) {
    if (!/Unable to boot device in current state: Booted/i.test(String(e.stderr || e.message))) throw e;
  }
  await execFileAsync('/usr/bin/xcrun', ['simctl', 'bootstatus', udid, '-b'], { timeout: 120000 });
  await hid.send({ action: 'reset' }).catch(() => {});
  return udid;
}

async function shutdownDevice(udid) {
  await execFileAsync('/usr/bin/xcrun', ['simctl', 'shutdown', udid], { timeout: 15000 }).catch(() => {});
  await hid.send({ action: 'reset' }).catch(() => {});
  return true;
}

async function captureFrame(udid) {
  const target = await resolveTargetUdid(udid);
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'aven-sim-frame-'));
  const file = path.join(dir, 'frame.jpg');
  try {
    await execFileAsync('/usr/bin/xcrun', ['simctl', 'io', target, 'screenshot', '--type=jpeg', file], { timeout: 8000, maxBuffer: 2 * 1024 * 1024 });
    const data = await fs.readFile(file);
    if (!data.length) throw Error('La capture du simulateur est vide.');
    return { udid: target, dataUrl: 'data:image/jpeg;base64,' + data.toString('base64') };
  } finally {
    await fs.unlink(file).catch(() => {});
    await fs.rmdir(dir).catch(() => {});
  }
}

async function getAppearance(udid) {
  const target = await resolveTargetUdid(udid);
  const { stdout } = await execFileAsync('/usr/bin/xcrun', ['simctl', 'ui', target, 'appearance'], { timeout: 6000 });
  return stdout.trim() === 'dark' ? 'dark' : 'light';
}

async function setAppearance(udid, mode) {
  const target = await resolveTargetUdid(udid);
  const val = mode === 'dark' ? 'dark' : 'light';
  await execFileAsync('/usr/bin/xcrun', ['simctl', 'ui', target, 'appearance', val], { timeout: 8000 });
  return { ok: true, mode: val };
}

async function pbCopy(udid, text) {
  const target = await resolveTargetUdid(udid);
  await new Promise((resolve, reject) => {
    const child = spawn('/usr/bin/xcrun', ['simctl', 'pbcopy', target], { stdio: ['pipe', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', d => (err += d.toString()));
    child.on('error', reject);
    child.on('close', code => (code === 0 ? resolve() : reject(Error(err || `pbcopy exit ${code}`))));
    child.stdin.end(String(text || ''));
  });
}

async function tapNormalized(udid, nx, ny) {
  const target = await resolveTargetUdid(udid);
  const x = Math.max(0.005, Math.min(0.995, Number.isFinite(Number(nx)) ? Number(nx) : 0.5));
  const y = Math.max(0.005, Math.min(0.995, Number.isFinite(Number(ny)) ? Number(ny) : 0.5));
  const res = await hid.send({ action: 'tap', udid: target, x, y });
  return { ok: Boolean(res?.ok), udid: target, error: res?.error || '' };
}

async function touchNormalized(udid, phase, nx, ny) {
  const target = await resolveTargetUdid(udid);
  const x = Math.max(0.005, Math.min(0.995, Number.isFinite(Number(nx)) ? Number(nx) : 0.5));
  const y = Math.max(0.005, Math.min(0.995, Number.isFinite(Number(ny)) ? Number(ny) : 0.5));
  const res = await hid.send({ action: 'touch', udid: target, phase, x, y });
  return { ok: Boolean(res?.ok), udid: target, error: res?.error || '' };
}

async function swipeNormalized(udid, x1, y1, x2, y2, durationMs = 260) {
  const target = await resolveTargetUdid(udid);
  const clamp = v => Math.max(0.005, Math.min(0.995, Number.isFinite(Number(v)) ? Number(v) : 0.5));
  const res = await hid.send({
    action: 'swipe',
    udid: target,
    x1: clamp(x1),
    y1: clamp(y1),
    x2: clamp(x2),
    y2: clamp(y2),
    steps: 12,
    durationMs: Math.max(100, Math.min(1000, Number(durationMs) || 260)),
  });
  return { ok: Boolean(res?.ok), udid: target, error: res?.error || '' };
}

async function pressButton(udid, button) {
  const target = await resolveTargetUdid(udid);
  const res = await hid.send({ action: 'button', udid: target, button: button || 'home' });
  return { ok: Boolean(res?.ok), udid: target, error: res?.error || '' };
}

async function typeText(udid, text) {
  const target = await resolveTargetUdid(udid);
  await pbCopy(target, text);
  const res = await hid.send({ action: 'paste', udid: target });
  return { ok: Boolean(res?.ok), udid: target, error: res?.error || '' };
}

async function rotateDevice() {
  // Apple's Simulator.app exposes device orientation via menu/shortcut; trigger quietly if running
  const script = `tell application "System Events"
  if exists process "Simulator" then
    tell process "Simulator"
      key code 124 using command down
      return "ok"
    end tell
  end if
  return "no-sim"
end tell`;
  try {
    const { stdout } = await execFileAsync('/usr/bin/osascript', ['-e', script], { timeout: 4000 });
    return { ok: stdout.trim() === 'ok' };
  } catch {
    return { ok: false };
  }
}

async function findXcodeContainer(projectPath) {
  if (!projectPath) return null;
  const entries = await fs.readdir(projectPath, { withFileTypes: true }).catch(() => []);
  const ws = entries.find(e => e.name.endsWith('.xcworkspace') && !e.name.startsWith('.'));
  if (ws) return { kind: 'workspace', file: path.join(projectPath, ws.name) };
  const proj = entries.find(e => e.name.endsWith('.xcodeproj') && !e.name.startsWith('.'));
  if (proj) return { kind: 'project', file: path.join(projectPath, proj.name) };
  for (const e of entries) {
    if (!e.isDirectory() || ['node_modules', '.git', 'Pods', 'build', 'dist', 'DerivedData'].includes(e.name)) continue;
    const sub = await fs.readdir(path.join(projectPath, e.name), { withFileTypes: true }).catch(() => []);
    const subWs = sub.find(x => x.name.endsWith('.xcworkspace'));
    if (subWs) return { kind: 'workspace', file: path.join(projectPath, e.name, subWs.name) };
    const subProj = sub.find(x => x.name.endsWith('.xcodeproj'));
    if (subProj) return { kind: 'project', file: path.join(projectPath, e.name, subProj.name) };
  }
  return null;
}

async function buildAndRunProject(udid, projectPath) {
  if (!projectPath) throw Error('Sélectionnez un projet Xcode dans la barre latérale.');
  const target = await resolveTargetUdid(udid);
  const container = await findXcodeContainer(projectPath);
  if (!container) throw Error(`Aucun projet Xcode (.xcodeproj / .xcworkspace) trouvé dans ${path.basename(projectPath)}.`);
  const flag = container.kind === 'workspace' ? '-workspace' : '-project';
  const listRes = await execFileAsync('/usr/bin/xcodebuild', [flag, container.file, '-list', '-json'], { timeout: 25000, maxBuffer: 4 * 1024 * 1024 });
  const info = JSON.parse(listRes.stdout);
  const schemes = info.workspace?.schemes || info.project?.schemes || [];
  const baseName = path.basename(container.file).replace(/\.(xcodeproj|xcworkspace)$/i, '');
  const scheme =
    schemes.find(s => s.toLowerCase() === baseName.toLowerCase()) ||
    schemes.find(s => !/tests|uitests|widgets|extension/i.test(s)) ||
    schemes[0];
  if (!scheme) throw Error('Aucun schéma Xcode exécutable trouvé.');
  const derived = path.join(os.tmpdir(), 'aven-xcode-derived-' + baseName.replace(/[^a-zA-Z0-9_-]/g, '_'));
  let buildStdout = '';
  try {
    const buildRes = await execFileAsync(
      '/usr/bin/xcodebuild',
      [
        flag,
        container.file,
        '-scheme',
        scheme,
        '-configuration',
        'Debug',
        '-sdk',
        'iphonesimulator',
        '-destination',
        `id=${target}`,
        '-derivedDataPath',
        derived,
        'build',
      ],
      { cwd: projectPath, timeout: 360000, maxBuffer: 16 * 1024 * 1024 }
    );
    buildStdout = buildRes.stdout || '';
  } catch (e) {
    const errText = String(e.stderr || e.stdout || e.message || '');
    const errLine = errText
      .split('\n')
      .filter(l => /\berror:/i.test(l))
      .slice(0, 3)
      .join(' · ');
    throw Error(errLine ? `Échec de compilation (${scheme}) : ${errLine}` : `Échec de compilation Xcode (${scheme}).`);
  }
  const productsDir = path.join(derived, 'Build', 'Products', 'Debug-iphonesimulator');
  const prodEntries = await fs.readdir(productsDir).catch(() => []);
  const appName =
    prodEntries.find(n => n.toLowerCase() === `${scheme.toLowerCase()}.app`) ||
    prodEntries.find(n => n.endsWith('.app') && !/tests/i.test(n));
  if (!appName) throw Error(`Build réussi mais aucun bundle .app trouvé dans ${productsDir}.`);
  const appPath = path.join(productsDir, appName);
  const plistRes = await execFileAsync('/usr/libexec/PlistBuddy', ['-c', 'Print :CFBundleIdentifier', path.join(appPath, 'Info.plist')], { timeout: 5000 });
  const bundleId = plistRes.stdout.trim();
  await execFileAsync('/usr/bin/xcrun', ['simctl', 'install', target, appPath], { timeout: 40000 });
  await execFileAsync('/usr/bin/xcrun', ['simctl', 'launch', target, bundleId], { timeout: 20000 });
  return { ok: true, udid: target, scheme, bundleId, logTail: buildStdout.slice(-800) };
}

const iosTools = [
  { type: 'function', function: { name: 'ios_list_devices', description: 'List available Xcode iOS Simulators and their Booted/Shutdown state.', parameters: { type: 'object', properties: {} } } },
  { type: 'function', function: { name: 'ios_boot', description: 'Boot an iOS Simulator by UDID (or the default iPhone) and show it live inside Aven Studio.', parameters: { type: 'object', properties: { udid: { type: 'string' } } } } },
  { type: 'function', function: { name: 'ios_screenshot', description: 'Capture the current screen of the embedded iOS Simulator to verify UI state.', parameters: { type: 'object', properties: { udid: { type: 'string' } } } } },
  { type: 'function', function: { name: 'ios_tap', description: 'Tap the embedded iOS Simulator screen at normalized coordinates x (0..1 left-to-right) and y (0..1 top-to-bottom). Shows the live Aven AI cursor on the device.', parameters: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, udid: { type: 'string' } }, required: ['x', 'y'] } } },
  { type: 'function', function: { name: 'ios_swipe', description: 'Swipe or scroll the embedded iOS Simulator from (x1, y1) to (x2, y2) in normalized coordinates (0..1).', parameters: { type: 'object', properties: { x1: { type: 'number' }, y1: { type: 'number' }, x2: { type: 'number' }, y2: { type: 'number' }, durationMs: { type: 'number' }, udid: { type: 'string' } }, required: ['x1', 'y1', 'x2', 'y2'] } } },
  { type: 'function', function: { name: 'ios_type', description: 'Type or paste text into the currently focused field of the iOS Simulator.', parameters: { type: 'object', properties: { text: { type: 'string' }, udid: { type: 'string' } }, required: ['text'] } } },
  { type: 'function', function: { name: 'ios_home', description: 'Press the Home button on the iOS Simulator.', parameters: { type: 'object', properties: { udid: { type: 'string' } } } } },
  { type: 'function', function: { name: 'ios_open_url', description: 'Open a URL or deep link inside the booted iOS Simulator.', parameters: { type: 'object', properties: { url: { type: 'string' }, udid: { type: 'string' } }, required: ['url'] } } },
  { type: 'function', function: { name: 'ios_build_and_run', description: 'Compile the selected Xcode project for iOS Simulator, install the .app, and launch it live in the embedded simulator.', parameters: { type: 'object', properties: { udid: { type: 'string' } } } } },
];

function registerIosSimulator({ ipcMain, emit, projects, offline = () => false }) {
  ipcMain.handle('sim:list', () => {
    hid.ensure().catch(() => {});
    return listDevices();
  });
  ipcMain.handle('sim:boot', async (_e, udid) => {
    const target = await resolveTargetUdid(udid);
    await bootDevice(target);
    return listDevices();
  });
  ipcMain.handle('sim:shutdown', async (_e, udid) => {
    await shutdownDevice(udid);
    return listDevices();
  });
  ipcMain.handle('sim:frame', (_e, udid) => captureFrame(udid));
  ipcMain.handle('sim:tap', async (_e, { udid, x, y }) => tapNormalized(udid, x, y));
  ipcMain.handle('sim:touch', async (_e, { udid, phase, x, y }) => touchNormalized(udid, phase, x, y));
  ipcMain.handle('sim:swipe', async (_e, { udid, x1, y1, x2, y2, durationMs }) => swipeNormalized(udid, x1, y1, x2, y2, durationMs));
  ipcMain.handle('sim:type', async (_e, { udid, text }) => typeText(udid, text));
  ipcMain.handle('sim:key', async (_e, { udid, usage }) => {
    const target = await resolveTargetUdid(udid);
    return hid.send({ action: 'key', udid: target, usage });
  });
  ipcMain.handle('sim:home', async (_e, udid) => pressButton(udid || 'booted', 'home'));
  ipcMain.handle('sim:button', async (_e, { udid, button }) => pressButton(udid || 'booted', button));
  ipcMain.handle('sim:rotate', () => rotateDevice());
  ipcMain.handle('sim:getAppearance', (_e, udid) => getAppearance(udid));
  ipcMain.handle('sim:appearance', (_e, { udid, mode }) => setAppearance(udid, mode));
  ipcMain.handle('sim:openurl', async (_e, { udid, url }) => {
    const target = await resolveTargetUdid(udid);
    await execFileAsync('/usr/bin/xcrun', ['simctl', 'openurl', target, String(url)], { timeout: 10000 });
    return { ok: true };
  });
  ipcMain.handle('sim:copyScreenshot', async (_e, udid) => {
    const target = await resolveTargetUdid(udid);
    const safeId = target.replace(/[^a-zA-Z0-9_-]/g, '');
    const tmpFile = path.join(os.tmpdir(), `aven-sim-clip-${safeId}.png`);
    await execFileAsync('/usr/bin/xcrun', ['simctl', 'io', target, 'screenshot', '--type=png', tmpFile], { timeout: 8000 });
    const img = nativeImage.createFromPath(tmpFile);
    if (!img.isEmpty()) clipboard.writeImage(img);
    return { ok: true };
  });
  ipcMain.handle('sim:buildRun', async (_e, { udid, projectId }) => {
    const all = projects();
    let p = all.find(x => x.id === projectId);
    if (!p) {
      // Automatically find the first Xcode project in workspace list if none selected
      for (const cand of all) {
        if (await findXcodeContainer(cand.path)) {
          p = cand;
          break;
        }
      }
    }
    if (!p) throw Error('Aucun projet Xcode ouvert dans Aven. Ajoutez votre dossier Xcode dans la barre latérale.');
    return buildAndRunProject(udid, p.path);
  });

  async function iosCall(project, name, args = {}) {
    emit('agent:status', `Simulateur iOS · ${name}`);
    if (name === 'ios_list_devices') return JSON.stringify(await listDevices());
    if (name === 'ios_boot') {
      const target = await resolveTargetUdid(args.udid);
      await bootDevice(target);
      return JSON.stringify({ booted: target });
    }
    if (name === 'ios_screenshot') {
      const frame = await captureFrame(args.udid);
      emit('simulator:cursor', { x: 0.5, y: 0.5, label: 'Aven · Capture', tap: false, at: Date.now() });
      return JSON.stringify({ udid: frame.udid, captured: true, bytes: frame.dataUrl.length });
    }
    if (name === 'ios_tap') {
      emit('simulator:cursor', { x: args.x, y: args.y, label: 'Aven · Tap', tap: true, at: Date.now() });
      const res = await tapNormalized(args.udid, args.x, args.y);
      return JSON.stringify(res);
    }
    if (name === 'ios_swipe') {
      emit('simulator:cursor', { x: args.x2, y: args.y2, label: 'Aven · Swipe', tap: true, at: Date.now() });
      const res = await swipeNormalized(args.udid, args.x1, args.y1, args.x2, args.y2, args.durationMs);
      return JSON.stringify(res);
    }
    if (name === 'ios_type') {
      emit('simulator:cursor', { x: 0.5, y: 0.72, label: 'Aven · Saisie', tap: false, at: Date.now() });
      const res = await typeText(args.udid, args.text);
      return JSON.stringify({ ...res, typed: String(args.text || '').slice(0, 80) });
    }
    if (name === 'ios_home') {
      emit('simulator:cursor', { x: 0.5, y: 0.96, label: 'Aven · Accueil', tap: true, at: Date.now() });
      const res = await pressButton(args.udid || 'booted', 'home');
      return JSON.stringify(res);
    }
    if (name === 'ios_open_url') {
      if (/^https?:/i.test(String(args.url))) require('./network-policy.cjs').assertOnline(offline(), String(args.url));
      const target = await resolveTargetUdid(args.udid);
      await execFileAsync('/usr/bin/xcrun', ['simctl', 'openurl', target, String(args.url)], { timeout: 10000 });
      return JSON.stringify({ ok: true, udid: target, url: args.url });
    }
    if (name === 'ios_build_and_run') {
      if (!project) throw Error('Sélectionnez un projet Xcode dans la conversation.');
      return JSON.stringify(await buildAndRunProject(args.udid, project.path));
    }
    throw Error('Outil iOS inconnu');
  }

  return { iosTools, iosCall, iosCapture: captureFrame };
}

module.exports = { registerIosSimulator };
