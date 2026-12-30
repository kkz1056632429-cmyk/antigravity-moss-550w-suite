// ===== AG_SIDEBAR_QUOTA_BEGIN =====
(function () {
  try {
    const electron = require('electron');
    const ipcMain = electron && electron.ipcMain;
    if (!ipcMain || globalThis.__AG_SIDEBAR_QUOTA_MAIN__) return;
    globalThis.__AG_SIDEBAR_QUOTA_MAIN__ = true;

    const fs = require('fs');
    const os = require('os');
    const path = require('path');
    const http = require('http');
    const https = require('https');

    const DAEMON_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'daemon');
    let cachedHub = { info: null, checkedAt: 0 };
    let cachedQuota = { data: null, fetchedAt: 0 };
    let cachedPlan = { data: null, fetchedAt: 0 };

    function isPidAlive(pid) {
      const n = Number(pid);
      if (!Number.isFinite(n) || n <= 0) return false;
      try {
        process.kill(n, 0);
        return true;
      } catch {
        return false;
      }
    }

    function discoverLiveHubDaemon(force) {
      const now = Date.now();
      if (!force && cachedHub.info && now - cachedHub.checkedAt < 10000 && isPidAlive(cachedHub.info.pid)) {
        return cachedHub.info;
      }
      try {
        if (!fs.existsSync(DAEMON_DIR)) return null;
        const files = fs.readdirSync(DAEMON_DIR)
          .filter((n) => n.startsWith('hub_') && n.endsWith('.json'))
          .map((n) => {
            const fp = path.join(DAEMON_DIR, n);
            try {
              return { fp, mtimeMs: fs.statSync(fp).mtimeMs };
            } catch {
              return null;
            }
          })
          .filter(Boolean)
          .sort((a, b) => b.mtimeMs - a.mtimeMs);
        for (const f of files) {
          try {
            const info = JSON.parse(fs.readFileSync(f.fp, 'utf8'));
            if (info && info.csrfToken && (info.httpPort || info.httpsPort) && isPidAlive(info.pid)) {
              cachedHub = { info, checkedAt: now };
              return info;
            }
          } catch {}
        }
      } catch {}
      return null;
    }

    function httpJsonRequest(opts) {
      return new Promise((resolve) => {
        const mod = opts.useHttps ? https : http;
        const payload = JSON.stringify(opts.body || {});
        let settled = false;
        const done = (val) => {
          if (settled) return;
          settled = true;
          resolve(val);
        };
        try {
          const req = mod.request(
            {
              hostname: '127.0.0.1',
              port: opts.port,
              path: opts.path,
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
                ...(opts.headers || {})
              },
              rejectUnauthorized: false,
              timeout: opts.timeoutMs || 3000
            },
            (res) => {
              let raw = '';
              res.setEncoding('utf8');
              res.on('data', (chunk) => {
                raw += chunk;
              });
              res.on('end', () => {
                if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
                  try {
                    done({ ok: true, data: JSON.parse(raw) });
                  } catch {
                    done({ ok: false, error: 'Invalid JSON' });
                  }
                } else {
                  done({ ok: false, error: `HTTP ${res.statusCode}` });
                }
              });
            }
          );
          req.on('timeout', () => {
            try { req.destroy(); } catch {}
            done({ ok: false, error: 'Timeout' });
          });
          req.on('error', (err) => done({ ok: false, error: err && err.message ? err.message : 'Request error' }));
          req.end(payload);
        } catch (err) {
          done({ ok: false, error: err && err.message ? err.message : 'Exception' });
        }
      });
    }

    async function callLsRpc(method, bodyObj, forceDiscover) {
      const hub = discoverLiveHubDaemon(forceDiscover);
      if (!hub) return null;
      const headers = { 'x-codeium-csrf-token': hub.csrfToken };
      const reqPath = `/exa.language_server_pb.LanguageServerService/${method}`;
      if (hub.httpPort) {
        const res = await httpJsonRequest({ port: hub.httpPort, path: reqPath, headers, body: bodyObj, useHttps: false, timeoutMs: 2800 });
        if (res.ok) return res.data;
      }
      if (hub.httpsPort) {
        const res = await httpJsonRequest({ port: hub.httpsPort, path: reqPath, headers, body: bodyObj, useHttps: true, timeoutMs: 2800 });
        if (res.ok) return res.data;
      }
      return null;
    }

    function shortGroupLabel(displayName) {
      const s = String(displayName || '').trim();
      const lower = s.toLowerCase();
      if (lower.includes('gemini')) return 'Gemini';
      if (lower.includes('claude')) return 'Claude / GPT';
      if (lower.includes('argon')) return 'Argon';
      return s.slice(0, 16) || 'Quota';
    }

    function shortGroupKey(displayName) {
      const lower = String(displayName || '').toLowerCase();
      if (lower.includes('gemini')) return 'gemini';
      if (lower.includes('claude')) return 'claude';
      if (lower.includes('argon')) return 'argon';
      return lower.replace(/[^a-z0-9]+/g, '_') || 'other';
    }

    async function fetchSidebarQuota(forceRefresh) {
      const now = Date.now();
      if (!forceRefresh && cachedQuota.data && now - cachedQuota.fetchedAt < 15000) {
        return {
          ok: true,
          groups: cachedQuota.data.groups,
          plan: cachedPlan.data || null,
          fetchedAtMs: cachedQuota.fetchedAt
        };
      }

      const metaBody = { metadata: { ideName: 'antigravity', extensionName: 'antigravity', locale: 'en' } };
      let qRes = await callLsRpc('RetrieveUserQuotaSummary', metaBody, false);
      if (!qRes) {
        qRes = await callLsRpc('RetrieveUserQuotaSummary', metaBody, true);
      }

      const rawGroups = qRes && qRes.response && Array.isArray(qRes.response.groups) ? qRes.response.groups : [];
      if (rawGroups.length > 0) {
        const groups = rawGroups.map((g) => {
          const buckets = (Array.isArray(g.buckets) ? g.buckets : []).map((b) => {
            const rem = typeof b.remainingFraction === 'number'
              ? Math.max(0, Math.min(1, b.remainingFraction))
              : 0;
            const resetAtMs = b.resetTime ? Date.parse(b.resetTime) || 0 : 0;
            return {
              bucketId: String(b.bucketId || ''),
              window: String(b.window || 'other'),
              displayName: String(b.displayName || ''),
              remainingPct: Math.round(rem * 1000) / 10,
              usedPct: Math.round((1 - rem) * 1000) / 10,
              resetAtIso: String(b.resetTime || ''),
              resetAtMs
            };
          });
          return {
            key: shortGroupKey(g.displayName),
            label: shortGroupLabel(g.displayName),
            fullName: String(g.displayName || ''),
            description: String(g.description || ''),
            buckets
          };
        });
        cachedQuota = { data: { groups }, fetchedAt: now };
      }

      if (forceRefresh || !cachedPlan.data || now - cachedPlan.fetchedAt > 120000) {
        const usRes = await callLsRpc('GetUserStatus', metaBody, false);
        const us = usRes && usRes.userStatus;
        if (us) {
          cachedPlan = {
            data: {
              email: String(us.email || ''),
              name: String(us.name || ''),
              planName: String((us.planStatus && us.planStatus.planInfo && us.planStatus.planInfo.planName) || '')
            },
            fetchedAt: now
          };
        }
      }

      if (cachedQuota.data) {
        return {
          ok: true,
          groups: cachedQuota.data.groups,
          plan: cachedPlan.data || null,
          fetchedAtMs: cachedQuota.fetchedAt
        };
      }
      return { ok: false, error: 'Language Server 未就绪', groups: [], plan: cachedPlan.data || null, fetchedAtMs: 0 };
    }

    try { ipcMain.removeHandler('ag-sidebar-quota:get'); } catch {}
    ipcMain.handle('ag-sidebar-quota:get', async (_evt, opts) => {
      try {
        return await fetchSidebarQuota(Boolean(opts && opts.force));
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : 'Query failed', groups: [] };
      }
    });

    // ===== Active Conversation Context Telemetry & Auto-Compact Support =====
    const BRAIN_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const contextCache = new Map(); // convId -> { data, fetchedAt }
    const transcriptCache = new Map(); // convId -> { mtimeMs, size, info }

    async function callConversationRpc(method, bodyObj, forceDiscover) {
      const hub = discoverLiveHubDaemon(forceDiscover);
      if (!hub) return null;
      const headers = {
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': hub.csrfToken,
        'x-codeium-csrf-token': hub.csrfToken
      };
      const reqPath = `/product.v1.ConversationService/${method}`;
      if (hub.httpPort) {
        const res = await httpJsonRequest({ port: hub.httpPort, path: reqPath, headers, body: bodyObj, useHttps: false, timeoutMs: 2500 });
        if (res.ok) return res.data;
      }
      if (hub.httpsPort) {
        const res = await httpJsonRequest({ port: hub.httpsPort, path: reqPath, headers, body: bodyObj, useHttps: true, timeoutMs: 2500 });
        if (res.ok) return res.data;
      }
      return null;
    }

    function readTranscriptCompactInfo(convId) {
      const empty = {
        completedCompactCount: 0,
        afterCheckpointHasPlanner: false,
        lastCheckpointEstTokens: 0,
        transcriptContextTokens: 0,
        hasPendingCompact: false,
        transcriptPlannerSteps: 0
      };
      if (!UUID_RE.test(convId)) return empty;
      const fp = path.join(BRAIN_DIR, convId, '.system_generated', 'logs', 'transcript.jsonl');
      let st;
      try {
        if (!fs.existsSync(fp)) return empty;
        st = fs.statSync(fp);
        if (!st.isFile()) return empty;
      } catch {
        return empty;
      }

      const cached = transcriptCache.get(convId);
      if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
        return cached.info;
      }

      try {
        // Avoid blocking main process on pathological multi-dozen-MB logs (read tail 4MB if ever huge)
        let raw = '';
        const MAX_READ = 4 * 1024 * 1024;
        if (st.size <= MAX_READ) {
          raw = fs.readFileSync(fp, 'utf8');
        } else {
          const fd = fs.openSync(fp, 'r');
          try {
            const buf = Buffer.allocUnsafe(MAX_READ);
            const n = fs.readSync(fd, buf, 0, MAX_READ, st.size - MAX_READ);
            raw = buf.toString('utf8', 0, n);
            const nl = raw.indexOf('\n');
            if (nl >= 0) raw = raw.slice(nl + 1);
          } finally {
            fs.closeSync(fd);
          }
        }

        const lines = raw.split(/\r?\n/);
        let completedCompactCount = 0;
        let afterCheckpointHasPlanner = false;
        let lastCheckpointEstTokens = 0;
        let transcriptContextTokens = 0;
        let hasPendingCompact = false;
        let transcriptPlannerSteps = 0;

        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          if (!line || line[0] !== '{') continue;
          const isCheckpoint = line.includes('"type":"CHECKPOINT"');
          const isPlanner = !isCheckpoint && line.includes('"type":"PLANNER_RESPONSE"');
          const isUser = !isCheckpoint && !isPlanner && line.includes('"type":"USER_INPUT"');
          if (!isCheckpoint && !isPlanner && !isUser) continue;

          let obj;
          try {
            obj = JSON.parse(line);
          } catch {
            continue;
          }
          if (!obj || typeof obj !== 'object') continue;

          if (obj.type === 'CHECKPOINT') {
            completedCompactCount += 1;
            afterCheckpointHasPlanner = false;
            hasPendingCompact = false;
            const bytes = Buffer.byteLength(String(obj.content || ''), 'utf8');
            const outTok = Number(obj.output_tokens) || 0;
            lastCheckpointEstTokens = Math.max(outTok, Math.round(bytes / 4), 2000);
          } else if (obj.type === 'PLANNER_RESPONSE') {
            transcriptPlannerSteps += 1;
            const inTok = Number(obj.input_tokens) || 0;
            const cacheTok = Number(obj.cache_read_tokens) || 0;
            const outTok = Number(obj.output_tokens) || 0;
            const total = inTok + cacheTok + outTok;
            if (total > 0) {
              transcriptContextTokens = total;
              if (inTok + cacheTok > 0) afterCheckpointHasPlanner = true;
            }
          } else if (obj.type === 'USER_INPUT') {
            const content = String(obj.content || '');
            if (/(?:<USER_REQUEST>\s*|^)\/compact(?:\s|<|$)/i.test(content)) {
              hasPendingCompact = true;
            } else {
              hasPendingCompact = false;
            }
          }
        }

        const info = {
          completedCompactCount,
          afterCheckpointHasPlanner,
          lastCheckpointEstTokens,
          transcriptContextTokens,
          hasPendingCompact,
          transcriptPlannerSteps
        };
        if (transcriptCache.size > 24) {
          const firstKey = transcriptCache.keys().next().value;
          if (firstKey) transcriptCache.delete(firstKey);
        }
        transcriptCache.set(convId, { mtimeMs: st.mtimeMs, size: st.size, info });
        return info;
      } catch {
        return empty;
      }
    }

    function inferFallbackMaxContext(modelName) {
      const m = String(modelName || '').toLowerCase();
      if (/claude|opus|sonnet|haiku/.test(m)) return 200000;
      if (/gpt-4o|o1|o3|o4/.test(m)) return 200000;
      return 512000;
    }

    async function fetchConversationContext(rawConvId, forceRefresh) {
      const cleanId = String(rawConvId || '').trim().toLowerCase();
      if (!UUID_RE.test(cleanId)) {
        return {
          ok: true,
          hasConversation: false,
          conversationId: '',
          contextTokens: 0,
          maxContextTokens: 0,
          contextPct: 0,
          modelDisplayName: '',
          requestCount: 0,
          completedCompactCount: 0,
          compacted: false,
          hasPendingCompact: false,
          runState: '',
          activeSubagents: 0,
          fetchedAtMs: Date.now()
        };
      }

      const now = Date.now();
      const cached = contextCache.get(cleanId);
      if (!forceRefresh && cached && now - cached.fetchedAt < 3200) {
        return cached.data;
      }

      const tInfo = readTranscriptCompactInfo(cleanId);
      const [gmRes, convRes, childrenRes] = await Promise.all([
        callLsRpc('GetCascadeTrajectoryGeneratorMetadata', {
          cascadeId: cleanId,
          generatorMetadataOffset: 0,
          includeMessages: false
        }, false),
        callConversationRpc('GetConversation', { conversationId: cleanId }, false),
        callConversationRpc('ListConversations', {
          parentConversationId: cleanId,
          pageSize: 20,
          includeArchived: false
        }, false)
      ]);

      const list = Array.isArray(gmRes && gmRes.generatorMetadata)
        ? gmRes.generatorMetadata
        : (Array.isArray(gmRes && gmRes.data && gmRes.data.generatorMetadata) ? gmRes.data.generatorMetadata : []);

      let requestCount = 0;
      let maxContextTokens = 0;
      let estimatedTokens = 0;
      let usageContextTokens = 0;
      let modelDisplayName = '';

      for (let i = list.length - 1; i >= 0; i--) {
        const item = list[i];
        const cm = item && item.chatModel;
        if (!cm) continue;
        requestCount += 1;
        if (!modelDisplayName) {
          modelDisplayName = String(
            cm.modelDisplayName ||
            (item.plannerConfig && item.plannerConfig.modelName) ||
            cm.model ||
            ''
          );
        }
        const cwm = cm.chatStartMetadata && cm.chatStartMetadata.contextWindowMetadata;
        if (cwm) {
          if (!maxContextTokens && Number(cwm.maxContextTokens) > 0) {
            maxContextTokens = Number(cwm.maxContextTokens);
          }
          if (!estimatedTokens && Number(cwm.estimatedTokensUsed) > 0) {
            estimatedTokens = Number(cwm.estimatedTokensUsed);
          }
        }
        if (!usageContextTokens && cm.usage) {
          const u = cm.usage;
          const uIn = Number(u.inputTokens) || 0;
          const uCacheRead = Number(u.cacheReadTokens) || 0;
          const uCacheWrite = Number(u.cacheWriteTokens) || 0;
          const uOut = Math.max(
            Number(u.outputTokens) || 0,
            (Number(u.responseOutputTokens) || 0) + (Number(u.thinkingOutputTokens) || 0)
          );
          const tot = uIn + uCacheRead + uCacheWrite + uOut;
          if (tot > 0) usageContextTokens = tot;
        }
      }

      const effectiveMax = maxContextTokens > 0 ? maxContextTokens : inferFallbackMaxContext(modelDisplayName);
      const compacted = tInfo.completedCompactCount > 0 && !tInfo.afterCheckpointHasPlanner;
      let contextTokens = 0;
      if (compacted) {
        contextTokens = tInfo.lastCheckpointEstTokens > 0
          ? tInfo.lastCheckpointEstTokens
          : Math.min(estimatedTokens || 8000, 12000);
      } else {
        contextTokens = usageContextTokens || estimatedTokens || tInfo.transcriptContextTokens || 0;
      }

      const contextPct = effectiveMax > 0 && contextTokens > 0
        ? Math.min(100, Math.round((contextTokens / effectiveMax) * 1000) / 10)
        : 0;

      const runState = String((convRes && convRes.state && convRes.state.runState) || '');
      const childList = Array.isArray(childrenRes && childrenRes.conversations) ? childrenRes.conversations : [];
      const activeSubagents = childList.filter((c) => {
        const rs = c && c.state && c.state.runState;
        return rs === 'RUN_STATE_RUNNING' || rs === 'RUN_STATE_CANCELLING';
      }).length;

      const data = {
        ok: true,
        hasConversation: true,
        conversationId: cleanId,
        contextTokens,
        maxContextTokens: effectiveMax,
        contextPct,
        modelDisplayName,
        requestCount: Math.max(requestCount, tInfo.transcriptPlannerSteps),
        completedCompactCount: tInfo.completedCompactCount,
        compacted,
        hasPendingCompact: tInfo.hasPendingCompact,
        runState,
        activeSubagents,
        fetchedAtMs: now
      };

      if (contextCache.size > 16) {
        const firstKey = contextCache.keys().next().value;
        if (firstKey) contextCache.delete(firstKey);
      }
      contextCache.set(cleanId, { data, fetchedAt: now });
      return data;
    }

    try { ipcMain.removeHandler('ag-sidebar-quota:get-context'); } catch {}
    ipcMain.handle('ag-sidebar-quota:get-context', async (_evt, opts) => {
      try {
        const convId = opts && opts.conversationId ? String(opts.conversationId) : '';
        return await fetchConversationContext(convId, Boolean(opts && opts.force));
      } catch (err) {
        return {
          ok: false,
          hasConversation: false,
          error: (err && err.message) || 'Context query failed',
          contextTokens: 0,
          maxContextTokens: 0,
          contextPct: 0
        };
      }
    });

    // ===== Boot Pack Loopback Server & Persistent Disk Preferences =====
    const QUOTA_DATA_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'scratch', 'ag-sidebar-quota');
    const PREFS_PATH = path.join(QUOTA_DATA_DIR, 'prefs.json');
    const BOOT_PACK_DIR = path.join(QUOTA_DATA_DIR, 'boot-pack');
    const CUSTOM_AUDIO_DIR = path.join(BOOT_PACK_DIR, 'custom-audio');

    function readDiskPrefs() {
      try {
        if (!fs.existsSync(PREFS_PATH)) return {};
        const raw = fs.readFileSync(PREFS_PATH, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed;
        }
      } catch {}
      return {};
    }

    function writeDiskPrefs(patch) {
      if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
        throw new Error('Invalid prefs payload');
      }
      if (!fs.existsSync(QUOTA_DATA_DIR)) {
        fs.mkdirSync(QUOTA_DATA_DIR, { recursive: true });
      }
      const current = readDiskPrefs();
      const merged = { ...current, ...patch, updatedAt: Date.now() };
      const serialized = JSON.stringify(merged, null, 2) + '\n';
      const tmpPath = `${PREFS_PATH}.tmp.${process.pid}.${Date.now()}`;
      try {
        fs.writeFileSync(tmpPath, serialized, 'utf8');
        fs.renameSync(tmpPath, PREFS_PATH);
      } catch {
        try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
        fs.writeFileSync(PREFS_PATH, serialized, 'utf8');
      }
      return merged;
    }
    const BOOT_MIME = {
      '.html': 'text/html; charset=utf-8',
      '.js': 'application/javascript; charset=utf-8',
      '.mjs': 'application/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.json': 'application/json; charset=utf-8',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
      '.webm': 'video/webm',
      '.ogg': 'audio/ogg',
      '.mp3': 'audio/mpeg',
      '.wav': 'audio/wav',
      '.m4a': 'audio/mp4',
      '.txt': 'text/plain; charset=utf-8'
    };
    const AUDIO_EXTS = ['.ogg', '.mp3', '.wav'];
    const BGM_EXTS = ['.mp3', '.ogg', '.wav', '.m4a'];

    let bootServerState = { server: null, baseUrl: '', promise: null };

    function safeResolveUnder(rootDir, relPath) {
      const rootResolved = path.resolve(rootDir);
      const target = path.resolve(rootResolved, relPath);
      if (target !== rootResolved && !target.startsWith(rootResolved + path.sep)) return null;
      return target;
    }

    function findFirstExisting(dir, stems, exts) {
      for (const stem of stems) {
        for (const ext of exts) {
          const fp = safeResolveUnder(dir, stem + ext);
          if (fp && fs.existsSync(fp)) {
            try {
              if (fs.statSync(fp).isFile()) return fp;
            } catch {}
          }
        }
      }
      return null;
    }

    function getCustomAudioSummary() {
      let hasCustomBgm = false;
      try {
        hasCustomBgm = Boolean(findFirstExisting(CUSTOM_AUDIO_DIR, ['bgm'], BGM_EXTS));
      } catch {}
      return { hasCustomBgm };
    }

    function resolveBootRequestFile(rawUrlPath) {
      let pathname = '/';
      try {
        pathname = decodeURIComponent(String(rawUrlPath || '/').split('?')[0]);
      } catch {
        return { status: 400 };
      }
      if (pathname.includes('\0')) return { status: 400 };

      // Boot stage host wrapper (used by native isolated WebContentsView)
      if (pathname === '/boot-stage.html') {
        const fp = safeResolveUnder(BOOT_PACK_DIR, 'boot-stage.html');
        return fp && fs.existsSync(fp) ? { file: fp } : { status: 404 };
      }

      // Custom BGM route
      if (pathname === '/custom/bgm') {
        const fp = findFirstExisting(CUSTOM_AUDIO_DIR, ['bgm'], BGM_EXTS);
        return fp ? { file: fp } : { status: 404 };
      }

      // dsh-startup-screen mechanical tick SFX route
      const startupAssetMatch = /^\/dsh-startup\/asset\/([a-zA-Z0-9_-]+)\.(mp3|ogg|wav)$/.exec(pathname);
      if (startupAssetMatch) {
        const stem = startupAssetMatch[1];
        const builtFp = safeResolveUnder(path.join(BOOT_PACK_DIR, 'startup', 'assets'), `${stem}.${startupAssetMatch[2]}`);
        return builtFp && fs.existsSync(builtFp) ? { file: builtFp } : { status: 404 };
      }

      // Restrict general static serving strictly to /550c/, /ueg/, /startup/, /sfx/
      const staticMatch = /^\/(550c|ueg|startup|sfx)\/(.*)$/.exec(pathname);
      if (!staticMatch) {
        if (pathname.includes('..')) return { status: 403 };
        return { status: 404 };
      }
      const subDir = staticMatch[1];
      const rel = staticMatch[2] || 'index.html';
      const baseDir = path.join(BOOT_PACK_DIR, subDir);
      const fp = safeResolveUnder(baseDir, rel);
      if (!fp) return { status: 403 };
      return { file: fp };
    }

    function serveBootFile(req, res, fp) {
      let st;
      try {
        st = fs.statSync(fp);
        if (!st.isFile()) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
      } catch {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const ext = path.extname(fp).toLowerCase();
      const contentType = BOOT_MIME[ext] || 'application/octet-stream';
      const total = st.size;
      const baseHeaders = {
        'Content-Type': contentType,
        'Cache-Control': 'no-store',
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*'
      };

      const rangeHeader = req.headers && req.headers.range;
      if (rangeHeader) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(String(rangeHeader).trim());
        if (!m) {
          res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        let start = m[1] === '' ? 0 : parseInt(m[1], 10);
        let end = m[2] === '' ? total - 1 : parseInt(m[2], 10);
        if (m[1] === '' && m[2] !== '') {
          const suffix = parseInt(m[2], 10);
          start = Math.max(0, total - suffix);
          end = total - 1;
        }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= total || end < start) {
          res.writeHead(416, { ...baseHeaders, 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        end = Math.min(end, total - 1);
        res.writeHead(206, {
          ...baseHeaders,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Content-Length': String(end - start + 1)
        });
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        const stream = fs.createReadStream(fp, { start, end });
        stream.on('error', () => { try { res.destroy(); } catch {} });
        stream.pipe(res);
        return;
      }

      res.writeHead(200, { ...baseHeaders, 'Content-Length': String(total) });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const stream = fs.createReadStream(fp);
      stream.on('error', () => { try { res.destroy(); } catch {} });
      stream.pipe(res);
    }

    function ensureBootServer() {
      if (bootServerState.baseUrl && bootServerState.server) {
        return Promise.resolve(bootServerState.baseUrl);
      }
      if (bootServerState.promise) return bootServerState.promise;
      bootServerState.promise = new Promise((resolve, reject) => {
        try {
          const server = http.createServer((req, res) => {
            if (req.method !== 'GET' && req.method !== 'HEAD') {
              res.writeHead(405, { Allow: 'GET, HEAD' });
              res.end();
              return;
            }
            const rawUrl = String(req.url || '/');
            if (rawUrl.startsWith('/__boot/event')) {
              try {
                const u = new URL(rawUrl, 'http://127.0.0.1');
                const runId = u.searchParams.get('run') || '';
                const evType = u.searchParams.get('type') || '';
                handleNativeBootEvent(runId, evType);
              } catch {}
              res.writeHead(204, {
                'Cache-Control': 'no-store',
                'Access-Control-Allow-Origin': '*'
              });
              res.end();
              return;
            }
            const resolved = resolveBootRequestFile(rawUrl);
            if (!resolved || !resolved.file) {
              res.writeHead((resolved && resolved.status) || 404);
              res.end('Not found');
              return;
            }
            serveBootFile(req, res, resolved.file);
          });
          server.on('error', (err) => {
            bootServerState.promise = null;
            reject(err);
          });
          server.listen(0, '127.0.0.1', () => {
            const addr = server.address();
            if (!addr || typeof addr !== 'object' || !addr.port) {
              bootServerState.promise = null;
              reject(new Error('Failed to bind loopback port'));
              return;
            }
            bootServerState.server = server;
            bootServerState.baseUrl = `http://127.0.0.1:${addr.port}`;
            try { server.unref(); } catch {}
            resolve(bootServerState.baseUrl);
          });
        } catch (err) {
          bootServerState.promise = null;
          reject(err);
        }
      });
      return bootServerState.promise;
    }

    // ===== Native Isolated WebContentsView Boot Engine (Zero UI Flash + Locked 60fps) =====
    const CONFIG_JSON_PATH = path.join(os.homedir(), '.gemini', 'config', 'config.json');
    let activeNativeBoot = null;
    let coldBootClaimed = false;
    let coldBootPlayed = false;
    let lastBootStartedAt = 0;
    let lastBootEndedAt = 0;
    let lastManualLaunchAt = 0;
    let nativeBootSeq = 0;

    function normalizeMainBootPrefs(raw) {
      const p = {
        engine: 'chain',
        trigger: 'we2',
        c550Mode: 'simple',
        c550FullStandalone: true,
        c550Scheme: 'amber',
        c550Speed: 1,
        operatorName: '',
        startupTheme: 'dark',
        startupSpeed: 1,
        crtOverlay: false
      };
      if (raw && typeof raw === 'object') {
        if (['chain', 'ueg', '550c', 'startup'].includes(raw.engine)) p.engine = raw.engine;
        if (['we2', 'always', 'manual'].includes(raw.trigger)) p.trigger = raw.trigger;
        if (raw.c550Mode === 'simple' || raw.c550Mode === 'full') p.c550Mode = raw.c550Mode;
        if (typeof raw.c550FullStandalone === 'boolean') p.c550FullStandalone = raw.c550FullStandalone;
        if (['amber', 'cyan', 'green', 'white'].includes(raw.c550Scheme)) p.c550Scheme = raw.c550Scheme;
        if ([0.75, 1, 1.5, 2].includes(Number(raw.c550Speed))) p.c550Speed = Number(raw.c550Speed);
        if (typeof raw.operatorName === 'string') p.operatorName = raw.operatorName.slice(0, 48);
        if (raw.startupTheme === 'dark' || raw.startupTheme === 'light') p.startupTheme = raw.startupTheme;
        if ([1, 1.5, 2].includes(Number(raw.startupSpeed))) p.startupSpeed = Number(raw.startupSpeed);
        if (typeof raw.crtOverlay === 'boolean') p.crtOverlay = raw.crtOverlay;
      }
      return p;
    }

    function isWe2ConfiguredSync(rawPrefs) {
      if (rawPrefs && typeof rawPrefs.lastWe2Active === 'boolean') {
        return rawPrefs.lastWe2Active;
      }
      // Read-only fallback to Antigravity userSettings before lastWe2Active has been recorded
      try {
        if (fs.existsSync(CONFIG_JSON_PATH)) {
          const cfg = JSON.parse(fs.readFileSync(CONFIG_JSON_PATH, 'utf8'));
          const us = cfg && cfg.userSettings;
          if (us && typeof us === 'object') {
            const isLight = us.themeMode === 'THEME_MODE_LIGHT';
            const themeObj = isLight ? (us.pluginThemeLight || us.pluginThemeDark) : (us.pluginThemeDark || us.pluginThemeLight);
            const preset = String((themeObj && themeObj.preset) || '');
            if (/流浪地球|MOSS|550W|Wandering Earth/i.test(preset)) return true;
          }
        }
      } catch {}
      return false;
    }

    function shouldAutoPlayOnColdLaunch(rawPrefs) {
      const prefs = normalizeMainBootPrefs(rawPrefs);
      if (prefs.trigger === 'manual') return false;
      if (prefs.trigger === 'always') return true;
      return isWe2ConfiguredSync(rawPrefs);
    }

    function getBootBackdropHex(prefs) {
      const isChain = prefs.engine === 'chain';
      if (prefs.engine === 'startup') {
        return prefs.startupTheme === 'light' ? '#e5e3df' : '#000000';
      }
      if (prefs.engine === 'ueg') return '#050506';
      const schemeBg = {
        amber: isChain ? '#050506' : '#050403',
        green: '#010601',
        cyan: '#010608',
        white: '#010101'
      };
      return schemeBg[prefs.c550Scheme] || '#050506';
    }

    function buildBootStageUrl(baseUrl, runId, prefs, isWe2, hasCustomBgm) {
      const q = new URLSearchParams();
      q.set('run', runId);
      q.set('engine', prefs.engine);
      q.set('c550Mode', prefs.c550Mode);
      q.set('c550FullStandalone', prefs.c550FullStandalone ? '1' : '0');
      q.set('c550Scheme', prefs.c550Scheme);
      q.set('c550Speed', String(prefs.c550Speed));
      q.set('startupTheme', prefs.startupTheme);
      q.set('startupSpeed', String(prefs.startupSpeed));
      q.set('operatorName', String(prefs.operatorName || '').trim() || '刘培强');
      q.set('brand', isWe2 ? 'moss' : 'antigravity');
      q.set('bgm', hasCustomBgm ? '1' : '0');
      return `${baseUrl}/boot-stage.html?${q.toString()}`;
    }

    function isHubBaseWindow(win) {
      if (!win || (typeof win.isDestroyed === 'function' && win.isDestroyed())) return false;
      if (typeof win.isFocusable === 'function' && !win.isFocusable()) return false;
      const cv = win.contentView;
      if (!cv || !Array.isArray(cv.children) || cv.children.length < 2) return false;
      let w = 0;
      let h = 0;
      try {
        if (typeof win.getContentSize === 'function') {
          const sz = win.getContentSize();
          w = sz[0] || 0;
          h = sz[1] || 0;
        }
        if ((w === 0 || h === 0) && typeof win.getBounds === 'function') {
          const b = win.getBounds();
          w = (b && b.width) || 0;
          h = (b && b.height) || 0;
        }
      } catch {}
      return w >= 480 && h >= 320;
    }

    function findHubWindow(senderWc) {
      const allWins = [];
      try {
        if (electron.BaseWindow && typeof electron.BaseWindow.getAllWindows === 'function') {
          allWins.push(...electron.BaseWindow.getAllWindows());
        }
      } catch {}
      if (senderWc) {
        for (const win of allWins) {
          if (!win || (typeof win.isDestroyed === 'function' && win.isDestroyed())) continue;
          try {
            if (win.webContents === senderWc) return win;
            const children = (win.contentView && win.contentView.children) || [];
            if (children.some((c) => c && c.webContents === senderWc)) return win;
          } catch {}
        }
      }
      for (const win of allWins) {
        if (isHubBaseWindow(win)) return win;
      }
      return null;
    }

    function handleNativeBootEvent(runId, evType) {
      if (!activeNativeBoot || activeNativeBoot.runId !== runId) return;
      if (evType === 'ready') {
        activeNativeBoot.onReady();
      } else if (evType === 'transparent') {
        activeNativeBoot.setTransparent();
      } else if (evType === 'handoff-reveal') {
        activeNativeBoot.notifyHandoffReveal();
      } else if (evType === 'visual-done') {
        activeNativeBoot.visualDone();
      } else if (evType === 'done') {
        activeNativeBoot.dispose();
      }
    }

    function launchNativeBootOnWindow(win, opts) {
      if (!electron || typeof electron.WebContentsView !== 'function') return false;
      if (!win || (typeof win.isDestroyed === 'function' && win.isDestroyed()) || !win.contentView) return false;
      const stageHtmlPath = path.join(BOOT_PACK_DIR, 'boot-stage.html');
      if (!fs.existsSync(stageHtmlPath)) return false;

      if (activeNativeBoot) {
        try { activeNativeBoot.dispose(); } catch {}
      }

      const diskPrefs = readDiskPrefs();
      const mergedRaw = (opts && opts.prefs && typeof opts.prefs === 'object')
        ? { ...diskPrefs, ...opts.prefs }
        : diskPrefs;
      const prefs = normalizeMainBootPrefs(mergedRaw);
      if (opts && opts.engine && ['chain', 'ueg', '550c', 'startup'].includes(opts.engine)) {
        prefs.engine = opts.engine;
      }
      const isWe2 = (opts && typeof opts.isWe2 === 'boolean') ? opts.isWe2 : isWe2ConfiguredSync(diskPrefs);
      const initialBg = getBootBackdropHex(prefs);
      const runId = `boot_${Date.now()}_${++nativeBootSeq}`;

      let view;
      try {
        view = new electron.WebContentsView({
          webPreferences: {
            contextIsolation: true,
            sandbox: true,
            nodeIntegration: false,
            transparent: true,
            backgroundThrottling: false,
            autoplayPolicy: 'no-user-gesture-required'
          }
        });
      } catch {
        return false;
      }

      let disposed = false;
      let visualFinished = false;
      let handoffNotified = false;
      let loadWatchdog = null;
      let totalWatchdog = null;
      let audioTailWatchdog = null;
      let skipFallbackTimer = null;
      let hubWcRef = null;
      try { hubWcRef = win.webContents || null; } catch {}

      const syncBounds = () => {
        if (disposed || visualFinished || !win || (typeof win.isDestroyed === 'function' && win.isDestroyed())) return;
        try {
          let w = 0;
          let h = 0;
          if (typeof win.getContentSize === 'function') {
            const sz = win.getContentSize();
            w = sz[0] || 0;
            h = sz[1] || 0;
          }
          if ((w === 0 || h === 0) && typeof win.getBounds === 'function') {
            const b = win.getBounds();
            w = (b && b.width) || 0;
            h = (b && b.height) || 0;
          }
          if (w > 0 && h > 0) {
            view.setBounds({ x: 0, y: 0, width: w, height: h });
          }
          // Keep bootView strictly at top layer above hubWcv/catcherView
          const children = win.contentView && win.contentView.children;
          if (Array.isArray(children) && children.length > 0 && children[children.length - 1] !== view) {
            try { win.contentView.addChildView(view); } catch {}
          }
        } catch {}
      };

      const notifyHandoffReveal = () => {
        if (disposed || handoffNotified) return;
        handoffNotified = true;
        try {
          const targets = new Set();
          if (win && !(typeof win.isDestroyed === 'function' && win.isDestroyed())) {
            if (win.webContents && win.webContents !== view.webContents) targets.add(win.webContents);
            const children = (win.contentView && win.contentView.children) || [];
            for (const c of children) {
              if (c && c.webContents && c.webContents !== view.webContents) targets.add(c.webContents);
            }
          }
          const payload = {
            runId,
            engine: prefs.engine,
            scheme: prefs.c550Scheme,
            operatorName: String(prefs.operatorName || '').trim(),
            isWe2
          };
          for (const wc of targets) {
            try {
              if (wc && !(typeof wc.isDestroyed === 'function' && wc.isDestroyed())) {
                wc.send?.('ag-sidebar-quota:boot-handoff', payload);
              }
            } catch {}
          }
        } catch {}
      };

      const visualDone = () => {
        if (disposed || visualFinished) return;
        visualFinished = true;
        if (loadWatchdog) { clearTimeout(loadWatchdog); loadWatchdog = null; }
        // Immediately shrink overlay to 0x0 and restore Antigravity focus so user gets instant mouse/keyboard control
        // while the invisible Web Audio reverb tail finishes fading out cleanly.
        try { view.setBounds({ x: 0, y: 0, width: 0, height: 0 }); } catch {}
        try {
          if (hubWcRef && !(typeof hubWcRef.isDestroyed === 'function' && hubWcRef.isDestroyed())) {
            hubWcRef.off?.('before-input-event', onBeforeInput);
            hubWcRef.focus?.();
          }
        } catch {}
        if (!audioTailWatchdog) {
          audioTailWatchdog = setTimeout(() => dispose(), 1800);
        }
      };

      const triggerSkip = () => {
        if (disposed) return;
        if (visualFinished) {
          dispose();
          return;
        }
        if (!skipFallbackTimer) {
          skipFallbackTimer = setTimeout(() => dispose(), 420);
        }
        try {
          if (view.webContents && !view.webContents.isDestroyed()) {
            view.webContents.executeJavaScript("window.postMessage('ag-550c:skip','*')").catch(() => dispose());
          } else {
            dispose();
          }
        } catch {
          dispose();
        }
      };

      const onBeforeInput = (ev, input) => {
        if (disposed || visualFinished) return;
        if (input && input.type === 'keyDown' && input.key === 'Escape') {
          try { if (ev && typeof ev.preventDefault === 'function') ev.preventDefault(); } catch {}
          triggerSkip();
        }
      };

      const onWinShow = () => {
        if (visualFinished) return;
        syncBounds();
        try {
          if (view.webContents && !view.webContents.isDestroyed()) view.webContents.focus();
        } catch {}
      };

      const dispose = () => {
        if (disposed) return;
        disposed = true;
        lastBootEndedAt = Date.now();
        if (loadWatchdog) { clearTimeout(loadWatchdog); loadWatchdog = null; }
        if (totalWatchdog) { clearTimeout(totalWatchdog); totalWatchdog = null; }
        if (audioTailWatchdog) { clearTimeout(audioTailWatchdog); audioTailWatchdog = null; }
        if (skipFallbackTimer) { clearTimeout(skipFallbackTimer); skipFallbackTimer = null; }
        if (activeNativeBoot && activeNativeBoot.runId === runId) {
          activeNativeBoot = null;
        }
        try {
          if (win && !(typeof win.isDestroyed === 'function' && win.isDestroyed())) {
            win.off?.('resize', syncBounds);
            win.off?.('maximize', syncBounds);
            win.off?.('unmaximize', syncBounds);
            win.off?.('enter-full-screen', syncBounds);
            win.off?.('leave-full-screen', syncBounds);
            win.off?.('show', onWinShow);
            win.off?.('closed', dispose);
            win.contentView?.off?.('bounds-changed', syncBounds);
            win.contentView?.removeChildView?.(view);
          }
        } catch {}
        try {
          if (hubWcRef && !(typeof hubWcRef.isDestroyed === 'function' && hubWcRef.isDestroyed())) {
            hubWcRef.off?.('before-input-event', onBeforeInput);
            if (!visualFinished) hubWcRef.focus?.();
          }
        } catch {}
        try {
          if (view.webContents && !(typeof view.webContents.isDestroyed === 'function' && view.webContents.isDestroyed())) {
            view.webContents.off?.('before-input-event', onBeforeInput);
            if (typeof view.webContents.close === 'function') {
              view.webContents.close({ waitForBeforeUnload: false });
            } else if (typeof view.webContents.destroy === 'function') {
              view.webContents.destroy();
            }
          }
        } catch {}
      };

      const setTransparent = () => {
        if (disposed) return;
        try { view.setBackgroundColor?.('#00000000'); } catch {}
      };

      const onReady = () => {
        if (disposed || visualFinished) return;
        if (loadWatchdog) { clearTimeout(loadWatchdog); loadWatchdog = null; }
        syncBounds();
        try {
          if (view.webContents && !view.webContents.isDestroyed()) view.webContents.focus();
        } catch {}
      };

      lastBootStartedAt = Date.now();
      activeNativeBoot = { runId, win, view, dispose, setTransparent, onReady, notifyHandoffReveal, visualDone };

      // Mount synchronously with solid backdrop color BEFORE hubWcv paints a single pixel!
      try { view.setBackgroundColor?.(initialBg); } catch {}
      syncBounds();
      try {
        win.contentView.addChildView(view);
      } catch {
        dispose();
        return false;
      }

      try {
        win.on?.('resize', syncBounds);
        win.on?.('maximize', syncBounds);
        win.on?.('unmaximize', syncBounds);
        win.on?.('enter-full-screen', syncBounds);
        win.on?.('leave-full-screen', syncBounds);
        win.on?.('show', onWinShow);
        win.once?.('closed', dispose);
        win.contentView?.on?.('bounds-changed', syncBounds);
      } catch {}

      try {
        if (view.webContents) {
          view.webContents.on?.('before-input-event', onBeforeInput);
          view.webContents.once?.('render-process-gone', dispose);
          view.webContents.on?.('did-fail-load', (_ev, errorCode, _desc, _url, isMainFrame) => {
            if (isMainFrame !== false && errorCode !== -3) dispose();
          });
        }
        if (hubWcRef) {
          hubWcRef.on?.('before-input-event', onBeforeInput);
        }
      } catch {}

      loadWatchdog = setTimeout(dispose, 5500);
      totalWatchdog = setTimeout(dispose, 55000);

      const loadStage = (baseUrl) => {
        if (disposed) return;
        const custom = getCustomAudioSummary();
        const url = buildBootStageUrl(baseUrl, runId, prefs, isWe2, custom.hasCustomBgm);
        try {
          const p = view.webContents.loadURL(url);
          if (p && typeof p.catch === 'function') p.catch(() => dispose());
        } catch {
          dispose();
        }
      };

      if (bootServerState.baseUrl) {
        loadStage(bootServerState.baseUrl);
      } else {
        ensureBootServer().then(loadStage).catch(() => dispose());
      }
      return true;
    }

    function tryAttachColdBoot() {
      if (coldBootClaimed) return;
      const hubWin = findHubWindow(null);
      if (!hubWin) return;
      coldBootClaimed = true;
      const rawPrefs = readDiskPrefs();
      if (!shouldAutoPlayOnColdLaunch(rawPrefs)) return;
      if (launchNativeBootOnWindow(hubWin, { isColdBoot: true })) {
        coldBootPlayed = true;
      }
    }

    // Start boot HTTP server eagerly at main startup so loopback port is already bound before window creation
    if (fs.existsSync(BOOT_PACK_DIR)) {
      ensureBootServer().catch(() => {});
    }

    if (electron.app && typeof electron.app.on === 'function') {
      electron.app.on('web-contents-created', () => {
        if (coldBootClaimed) return;
        setImmediate(() => {
          try { tryAttachColdBoot(); } catch {}
        });
      });
    }

    try { ipcMain.removeAllListeners('ag-sidebar-quota:get-cold-boot-status-sync'); } catch {}
    if (typeof ipcMain.on === 'function') {
      ipcMain.on('ag-sidebar-quota:get-cold-boot-status-sync', (event) => {
        try {
          event.returnValue = {
            claimed: coldBootClaimed,
            played: coldBootPlayed,
            active: Boolean(activeNativeBoot),
            lastBootStartedAt,
            lastBootEndedAt,
            nativeSupported: typeof electron.WebContentsView === 'function'
          };
        } catch {
          try { event.returnValue = { claimed: false, played: false, active: false, lastBootStartedAt: 0, lastBootEndedAt: 0, nativeSupported: false }; } catch {}
        }
      });
    }

    try { ipcMain.removeHandler('ag-sidebar-quota:play-boot-native'); } catch {}
    ipcMain.handle('ag-sidebar-quota:play-boot-native', async (event, opts) => {
      try {
        if (!fs.existsSync(path.join(BOOT_PACK_DIR, 'boot-stage.html'))) {
          return { ok: false, fallback: true, error: 'boot-stage.html missing' };
        }
        const isForced = Boolean(opts && opts.force);
        const source = String((opts && opts.source) || (isForced ? 'manual' : 'auto'));
        const now = Date.now();
        if (isForced) {
          if (now - lastManualLaunchAt < 350) {
            return { ok: true, mode: 'native-wcv', skipped: 'debounce' };
          }
          lastManualLaunchAt = now;
        } else {
          // Ironclad anti-double-launch guard: never interrupt an active boot or replay on cold/CSS hydration race
          if (activeNativeBoot) {
            return { ok: true, mode: 'native-wcv', skipped: 'already-active' };
          }
          if (source === 'cold-fallback' && (coldBootClaimed || coldBootPlayed)) {
            return { ok: true, mode: 'native-wcv', skipped: 'cold-already-claimed' };
          }
          if (source === 'theme-switch' && (now - lastBootStartedAt < 25000 || now - lastBootEndedAt < 10000)) {
            return { ok: true, mode: 'native-wcv', skipped: 'theme-cooldown' };
          }
          if (now - lastBootStartedAt < 15000 || now - lastBootEndedAt < 6000) {
            return { ok: true, mode: 'native-wcv', skipped: 'auto-cooldown' };
          }
        }
        const hubWin = findHubWindow(event && event.sender);
        if (!hubWin) {
          return { ok: false, fallback: true, error: 'Hub window not found' };
        }
        const started = launchNativeBootOnWindow(hubWin, opts || {});
        if (started && source === 'cold-fallback') {
          coldBootClaimed = true;
          coldBootPlayed = true;
        }
        return started ? { ok: true, mode: 'native-wcv' } : { ok: false, fallback: true };
      } catch (err) {
        return { ok: false, fallback: true, error: (err && err.message) || 'Native boot failed' };
      }
    });

    try { ipcMain.removeHandler('ag-sidebar-quota:load-prefs'); } catch {}
    ipcMain.handle('ag-sidebar-quota:load-prefs', async () => {
      try {
        return { ok: true, prefs: readDiskPrefs(), path: PREFS_PATH };
      } catch (err) {
        return { ok: false, prefs: {}, error: (err && err.message) || 'Load prefs failed', path: PREFS_PATH };
      }
    });

    try { ipcMain.removeHandler('ag-sidebar-quota:save-prefs'); } catch {}
    ipcMain.handle('ag-sidebar-quota:save-prefs', async (_event, patch) => {
      try {
        const saved = writeDiskPrefs(patch);
        return { ok: true, prefs: saved, path: PREFS_PATH };
      } catch (err) {
        return { ok: false, error: (err && err.message) || 'Save prefs failed', path: PREFS_PATH };
      }
    });

    try { ipcMain.removeHandler('ag-sidebar-quota:get-boot-server'); } catch {}
    ipcMain.handle('ag-sidebar-quota:get-boot-server', async () => {
      try {
        if (!fs.existsSync(BOOT_PACK_DIR)) {
          return { ok: false, error: 'boot-pack 目录不存在', bootPackDir: BOOT_PACK_DIR };
        }
        const baseUrl = await ensureBootServer();
        const custom = getCustomAudioSummary();
        return {
          ok: true,
          baseUrl,
          hasCustomBgm: custom.hasCustomBgm,
          customAudioDir: CUSTOM_AUDIO_DIR,
          prefs: readDiskPrefs()
        };
      } catch (err) {
        return { ok: false, error: (err && err.message) || 'Boot server error' };
      }
    });

    try { ipcMain.removeHandler('ag-sidebar-quota:open-custom-audio-dir'); } catch {}
    ipcMain.handle('ag-sidebar-quota:open-custom-audio-dir', async () => {
      try {
        if (!fs.existsSync(CUSTOM_AUDIO_DIR)) fs.mkdirSync(CUSTOM_AUDIO_DIR, { recursive: true });
        if (electron && electron.shell && typeof electron.shell.openPath === 'function') {
          const msg = await electron.shell.openPath(CUSTOM_AUDIO_DIR);
          return { ok: !msg, error: msg || '', path: CUSTOM_AUDIO_DIR };
        }
        return { ok: false, error: 'shell.openPath 不可用', path: CUSTOM_AUDIO_DIR };
      } catch (err) {
        return { ok: false, error: (err && err.message) || 'Failed to open directory', path: CUSTOM_AUDIO_DIR };
      }
    });
  } catch {}
})();
// ===== AG_SIDEBAR_QUOTA_END =====
