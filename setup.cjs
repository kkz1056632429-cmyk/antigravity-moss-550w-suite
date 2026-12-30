#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawn } = require('node:child_process');
const { readAsarLayout, patchAsarArchive, validateAsarCandidate } = require('./src/asar_patcher');

const REPO_ROOT = __dirname;
const MARKER_BEGIN = '// ===== AG_SIDEBAR_QUOTA_BEGIN =====';
const MARKER_END = '// ===== AG_SIDEBAR_QUOTA_END =====';

const RUNTIME_DATA_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'scratch', 'ag-sidebar-quota');
const RUNTIME_BOOT_PACK_DIR = path.join(RUNTIME_DATA_DIR, 'boot-pack');
const PLUGINS_DIR = path.join(os.homedir(), '.gemini', 'config', 'plugins');
const THEME_SRC_DIR = path.join(REPO_ROOT, 'theme', 'wandering-earth-2-theme');
const THEME_DST_DIR = path.join(PLUGINS_DIR, 'wandering-earth-2-theme');

function copyDirRecursive(src, dst, preserveRelPaths = new Set(), relBase = '') {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dst, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
    const sPath = path.join(src, entry.name);
    const dPath = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(sPath, dPath, preserveRelPaths, rel);
    } else if (entry.isFile()) {
      if (preserveRelPaths.has(rel) && fs.existsSync(dPath)) continue;
      fs.copyFileSync(sPath, dPath);
    }
  }
}

function syncRuntimeAssets() {
  const result = { themeSynced: false, bootPackSynced: false };
  // 1. Sync official dual-mode Wandering Earth 2 UI Theme plugin
  if (fs.existsSync(THEME_SRC_DIR)) {
    copyDirRecursive(THEME_SRC_DIR, THEME_DST_DIR);
    result.themeSynced = true;
  }
  // 2. Sync boot-pack (preserve user's custom avatar.jpg & custom-audio/bgm.* if already customized)
  const srcBoot = path.join(REPO_ROOT, 'boot-pack');
  if (fs.existsSync(srcBoot)) {
    if (path.resolve(srcBoot) !== path.resolve(RUNTIME_BOOT_PACK_DIR)) {
      const preserve = new Set([
        'custom-audio/bgm.mp3',
        'custom-audio/bgm.ogg',
        'custom-audio/bgm.wav',
        'custom-audio/bgm.m4a'
      ]);
      copyDirRecursive(srcBoot, RUNTIME_BOOT_PACK_DIR, preserve);
    }
    result.bootPackSynced = true;
  }
  return result;
}

function resolveAntigravityResourcesDir(explicitDir) {
  if (explicitDir && fs.existsSync(path.join(explicitDir, 'app.asar'))) return explicitDir;
  const candidates = [];
  if (process.platform === 'win32') {
    const localApp = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(
      path.join(localApp, 'Programs', 'antigravity', 'resources'),
      path.join(localApp, 'Programs', 'Antigravity', 'resources')
    );
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Antigravity.app/Contents/Resources');
  } else {
    candidates.push(
      '/opt/Antigravity/resources',
      '/usr/share/antigravity/resources',
      path.join(os.homedir(), '.local', 'share', 'antigravity', 'resources')
    );
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'app.asar'))) return dir;
  }
  return '';
}

function isAntigravityRunning() {
  if (process.platform !== 'win32') return false;
  try {
    const out = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', "(Get-Process -Name 'Antigravity' -ErrorAction SilentlyContinue).Count"],
      { encoding: 'utf8', timeout: 4000 }
    ).trim();
    return parseInt(out, 10) > 0;
  } catch {
    return false;
  }
}

function killAntigravityWindows() {
  if (process.platform !== 'win32') return;
  try {
    execFileSync('taskkill.exe', ['/f', '/im', 'Antigravity.exe', '/t'], { stdio: 'ignore', timeout: 6000 });
  } catch {}
}

function relaunchAntigravityWindows(resourcesDir) {
  if (process.platform !== 'win32' || !resourcesDir) return;
  const exe = path.join(path.dirname(resourcesDir), 'Antigravity.exe');
  if (!fs.existsSync(exe)) return;
  try {
    const child = spawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: false });
    child.unref();
  } catch {}
}

function stripSidebarQuotaMarkers(text) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\n?${esc(MARKER_BEGIN)}[\\s\\S]*?${esc(MARKER_END)}\\n?`, 'g');
  return String(text || '').replace(re, '').trimEnd();
}

function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) {}
  }
}

function buildPatchedAsar(resourcesDir, stripOnly = false) {
  const asarPath = path.join(resourcesDir, 'app.asar');
  const stagedPath = path.join(resourcesDir, 'app.asar.sidebar-quota-staged');
  const bakPath = path.join(resourcesDir, 'app.asar.sidebar-quota.bak');

  if (!fs.existsSync(asarPath)) {
    throw new Error(`app.asar not found in ${resourcesDir}`);
  }

  const mainPatch = fs.readFileSync(path.join(REPO_ROOT, 'hud', 'sidebar_quota_main.js'), 'utf8').trim();
  const preloadPatch = fs.readFileSync(path.join(REPO_ROOT, 'hud', 'sidebar_quota_preload.js'), 'utf8').trim();

  const buildDir = fs.mkdtempSync(path.join(resourcesDir, '.ag-sq-build-'));
  try {
    const sourceCopy = path.join(buildDir, 'source.asar');
    fs.copyFileSync(asarPath, sourceCopy);
    if (!fs.existsSync(bakPath)) {
      fs.copyFileSync(asarPath, bakPath);
    }
    const candidatePath = path.join(buildDir, 'candidate.asar');

    const modifierMap = new Map([
      [
        'dist/main.js',
        (orig) => {
          const cleaned = stripSidebarQuotaMarkers(orig);
          return stripOnly ? cleaned + '\n' : cleaned + '\n\n' + mainPatch + '\n';
        }
      ],
      [
        'dist/preload.js',
        (orig) => {
          const cleaned = stripSidebarQuotaMarkers(orig);
          return stripOnly ? cleaned + '\n' : cleaned + '\n\n' + preloadPatch + '\n';
        }
      ]
    ]);

    const modified = patchAsarArchive(sourceCopy, candidatePath, modifierMap);
    if (!modified.has('dist/main.js') || !modified.has('dist/preload.js')) {
      throw new Error('app.asar is missing dist/main.js or dist/preload.js');
    }

    const requiredMarkers = stripOnly
      ? []
      : [
          { file: 'dist/main.js', marker: MARKER_BEGIN },
          { file: 'dist/preload.js', marker: MARKER_BEGIN }
        ];
    validateAsarCandidate(sourceCopy, candidatePath, ['dist/main.js', 'dist/preload.js'], requiredMarkers);

    for (const [relPath, buf] of modified.entries()) {
      const checkPath = path.join(buildDir, path.basename(relPath));
      fs.writeFileSync(checkPath, buf);
      execFileSync(process.execPath, ['--check', checkPath], { stdio: 'pipe' });
    }

    fs.copyFileSync(candidatePath, stagedPath);
    return { asarPath, stagedPath };
  } finally {
    try { fs.rmSync(buildDir, { recursive: true, force: true }); } catch {}
  }
}

function swapStagedAsar(asarPath, stagedPath, allowKill) {
  if (!fs.existsSync(stagedPath)) return { applied: false, reason: 'No staged asar' };
  const running = isAntigravityRunning();
  if (running && !allowKill) {
    return { applied: false, reason: 'Antigravity is running (pass --kill to close & apply safely)' };
  }
  if (running && allowKill) {
    killAntigravityWindows();
  }
  const maxAttempts = allowKill ? 25 : 1;
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const tmpPrev = `${asarPath}.sqprev.${Date.now()}`;
    try {
      const fd = fs.openSync(asarPath, 'r+');
      fs.closeSync(fd);
      fs.copyFileSync(asarPath, tmpPrev);
      fs.copyFileSync(stagedPath, asarPath);
      fs.rmSync(stagedPath, { force: true });
      fs.rmSync(tmpPrev, { force: true });
      return { applied: true };
    } catch (err) {
      lastErr = err;
      try {
        if (fs.existsSync(tmpPrev)) {
          fs.copyFileSync(tmpPrev, asarPath);
          fs.rmSync(tmpPrev, { force: true });
        }
      } catch {}
      const code = err && err.code;
      if (attempt < maxAttempts && (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES')) {
        sleepSync(180);
        continue;
      }
      break;
    }
  }
  return { applied: false, reason: (lastErr && (lastErr.code || lastErr.message)) || 'Swap failed' };
}

function checkStatus(resourcesDir) {
  const out = {
    resourcesDir: resourcesDir || '',
    asarExists: false,
    themeInstalled: fs.existsSync(path.join(THEME_DST_DIR, 'plugin.json')),
    bootPackInstalled: fs.existsSync(path.join(RUNTIME_BOOT_PACK_DIR, 'boot-stage.html')),
    sidebarQuotaMainPatched: false,
    sidebarQuotaPreloadPatched: false,
    nekoHudIntact: false,
    zhLocalizationIntact: false,
    stagedReady: false
  };
  if (!resourcesDir) return out;
  const asarPath = path.join(resourcesDir, 'app.asar');
  const stagedPath = path.join(resourcesDir, 'app.asar.sidebar-quota-staged');
  out.stagedReady = fs.existsSync(stagedPath);
  if (!fs.existsSync(asarPath)) return out;
  out.asarExists = true;
  const layout = readAsarLayout(asarPath);
  const mainFile = layout.files.get('dist/main.js');
  const preloadFile = layout.files.get('dist/preload.js');
  if (mainFile && mainFile.body) {
    out.sidebarQuotaMainPatched = mainFile.body.includes(Buffer.from(MARKER_BEGIN, 'utf8'));
  }
  if (preloadFile && preloadFile.body) {
    out.sidebarQuotaPreloadPatched = preloadFile.body.includes(Buffer.from(MARKER_BEGIN, 'utf8'));
    out.nekoHudIntact = preloadFile.body.includes(Buffer.from('GEMINI_NEKO_HUD_BEGIN', 'utf8'));
    out.zhLocalizationIntact = preloadFile.body.includes(Buffer.from('AG_ZH_BEGIN:engine', 'utf8'));
  }
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const idxDir = args.indexOf('--install-dir');
  const explicitDir = idxDir !== -1 ? args[idxDir + 1] : '';
  const resourcesDir = resolveAntigravityResourcesDir(explicitDir);

  if (args.includes('--check')) {
    console.log(JSON.stringify(checkStatus(resourcesDir), null, 2));
    return;
  }

  if (args.includes('--theme-only')) {
    const synced = syncRuntimeAssets();
    console.log('[moss-550w-suite] Synced theme & boot-pack assets:', JSON.stringify(synced));
    return;
  }

  if (!resourcesDir) {
    throw new Error('Could not find Antigravity resources/app.asar');
  }

  const allowKill = args.includes('--kill');
  const relaunch = args.includes('--relaunch');
  const isUninstall = args.includes('--uninstall');

  if (!isUninstall) {
    const synced = syncRuntimeAssets();
    console.log('[moss-550w-suite] Assets synced:', JSON.stringify(synced));
  }

  const built = buildPatchedAsar(resourcesDir, isUninstall);
  const swap = swapStagedAsar(built.asarPath, built.stagedPath, allowKill);
  if (swap.applied) {
    console.log(isUninstall
      ? '[moss-550w-suite] Uninstalled cleanly (other patches preserved).'
      : '[moss-550w-suite] Installed cleanly! Theme + Boot Cinema + Sidebar Quota HUD ready.');
    if (relaunch) relaunchAntigravityWindows(resourcesDir);
  } else {
    console.log('[moss-550w-suite] Validated & staged at:', built.stagedPath);
    console.log('[moss-550w-suite] Not swapped yet:', swap.reason);
    console.log('  Run 一键安装.bat (or `node setup.cjs --kill --relaunch`) to apply.');
    if (allowKill) process.exitCode = 1;
  }
}

try {
  main();
} catch (err) {
  console.error('[moss-550w-suite] Error:', err && err.message ? err.message : err);
  process.exit(1);
}
