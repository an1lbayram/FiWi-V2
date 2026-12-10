const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const notifier = require('node-notifier');
const cron = require('node-cron');
const fs = require('fs');
const crypto = require('crypto');

const {
  getProfileDetails,
  getAllSavedProfilesDetails,
  deleteProfile,
  getActiveInterface,
  scanNearbyNetworks,
  scanLocalDevices,
  pingHost,
  runSecurityAudit,
  exportProfilesToCSV,
  isValidProfileName
} = require('./wifiService');

// Allowed browser origin for CORS. Override via ALLOWED_ORIGIN env var if the
// client is served from somewhere other than the Vite dev server default.
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'http://localhost:5173';

// Local-only auth token: generated fresh on every server start and required
// (via the X-DatHex-Token header) on endpoints that can return Wi-Fi passwords
// or mutate saved profiles. Printed to the console and written to a
// gitignored file so a local client/tool can read it.
const AUTH_TOKEN = crypto.randomBytes(24).toString('hex');
const TOKEN_FILE = path.join(__dirname, '.local-token');
try {
  fs.writeFileSync(TOKEN_FILE, AUTH_TOKEN, { encoding: 'utf8', mode: 0o600 });
} catch (e) {
  console.warn('[WARN] Could not write local token file:', e.message);
}

// Constant-time comparison: avoids leaking token bytes via response-time
// differences (defense in depth even though this server is loopback-only).
function tokensMatch(provided) {
  if (typeof provided !== 'string' || provided.length !== AUTH_TOKEN.length) return false;
  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(AUTH_TOKEN));
}

function requireLocalToken(req, res, next) {
  const provided = req.get('X-DatHex-Token');
  if (!provided || !tokensMatch(provided)) {
    return res.status(401).json({ success: false, error: 'Unauthorized: missing or invalid X-DatHex-Token header' });
  }
  next();
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ALLOWED_ORIGIN,
    methods: ['GET', 'POST']
  }
});

app.use(cors({ origin: ALLOWED_ORIGIN }));
app.use(helmet({
  contentSecurityPolicy: false,
}));
app.use(express.json());

function errorMessage(err) {
  return err && typeof err.message === 'string' ? err.message : 'Unexpected server error';
}
// (superseded by wifiService.isValidProfileName, re-exported and used above)
// name.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(name);
// Serve static frontend files from React client build
app.use(express.static(path.join(__dirname, '../client/dist')));

const PORT = 3002;

// Cache mechanism for fast response
const cache = {
  profiles: { data: null, timestamp: 0 },
  nearby: { data: null, timestamp: 0 },
  active: { data: null, timestamp: 0 }
};
const CACHE_TTL = 15 * 1000; // 15 seconds cache

// GET /api/profiles - Fetch all saved Wi-Fi profiles with details & passwords
app.get('/api/profiles', requireLocalToken, async (req, res) => {
  const force = req.query.force === 'true';
  if (!force && cache.profiles.data && (Date.now() - cache.profiles.timestamp < CACHE_TTL)) {
    return res.json({ success: true, cached: true, profiles: cache.profiles.data });
  }

  try {
    const profiles = await getAllSavedProfilesDetails();
    cache.profiles.data = profiles;
    cache.profiles.timestamp = Date.now();
    res.json({ success: true, cached: false, profiles });
  } catch (err) {
    res.status(500).json({ success: false, error: errorMessage(err) });
  }
});

// GET /api/profiles/:name - Details for specific profile
app.get('/api/profiles/:name', requireLocalToken, async (req, res) => {
  if (!isValidProfileName(req.params.name)) {
    return res.status(400).json({ success: false, error: 'Invalid profile name' });
  }
  try {
    const details = await getProfileDetails(req.params.name);
    res.json(details);
  } catch (err) {
    res.status(500).json({ success: false, error: errorMessage(err) });
  }
});

// POST /api/profiles/delete - Delete/Forget Wi-Fi profile
app.post('/api/profiles/delete', requireLocalToken, async (req, res) => {
  const name = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body.name : undefined;
  if (name === undefined || name === null || name === '') {
    return res.status(400).json({ success: false, message: 'Profile name is required' });
  }
  if (!isValidProfileName(name)) {
    return res.status(400).json({ success: false, message: 'Invalid profile name' });
  }

  try {
    const result = await deleteProfile(name);
    cache.profiles.data = null; // Invalidate cache
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: errorMessage(err) });
  }
});

// GET /api/active - Get current connected Wi-Fi connection info
app.get('/api/active', async (req, res) => {
  try {
    const info = await getActiveInterface();
    res.json(info);
  } catch (err) {
    res.status(500).json({ success: false, error: errorMessage(err) });
  }
});

// GET /api/nearby - Scan nearby Wi-Fi networks & channel advice
app.get('/api/nearby', async (req, res) => {
  const force = req.query.force === 'true';
  if (!force && cache.nearby.data && (Date.now() - cache.nearby.timestamp < CACHE_TTL)) {
    return res.json({ cached: true, ...cache.nearby.data });
  }

  try {
    const data = await scanNearbyNetworks();
    cache.nearby.data = data;
    cache.nearby.timestamp = Date.now();
    res.json({ cached: false, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: errorMessage(err) });
  }
});

// GET /api/devices - Local network device scanner
app.get('/api/devices', async (req, res) => {
  try {
    const data = await scanLocalDevices();
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, error: errorMessage(err) });
  }
});

// GET /api/audit - Run Wi-Fi security audit
app.get('/api/audit', async (req, res) => {
  try {
    const audit = await runSecurityAudit();
    res.json(audit);
  } catch (err) {
    res.status(500).json({ success: false, error: errorMessage(err) });
  }
});

// GET /api/ping - Test network latency
app.get('/api/ping', async (req, res) => {
  const targets = ['8.8.8.8', '1.1.1.1', '9.9.9.9'];
  try {
    const results = await Promise.all(targets.map(host => pingHost(host)));
    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, error: errorMessage(err) });
  }
});

// GET /api/export - Export all profiles & audit report as JSON
app.get('/api/export', requireLocalToken, async (req, res) => {
  try {
    const profiles = await getAllSavedProfilesDetails();
    const active = await getActiveInterface();
    const audit = await runSecurityAudit();

    const exportData = {
      app: 'FiWi V2',
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      activeConnection: active,
      securityAudit: audit,
      savedProfiles: profiles.map(p => ({
        name: p.name,
        ssid: p.ssid,
        password: p.password,
        authentication: p.authentication,
        cipher: p.cipher
      }))
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="fiwi-v2-export.json"');
    res.send(JSON.stringify(exportData, null, 2));
  } catch (err) {
    res.status(500).json({ success: false, error: errorMessage(err) });
  }
});

// GET /api/export/csv - Export saved profiles as CSV file
app.get('/api/export/csv', requireLocalToken, async (req, res) => {
  try {
    const profiles = await getAllSavedProfilesDetails();
    const csvData = exportProfilesToCSV(profiles);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="fiwi-v2-passwords.csv"');
    res.send('\uFEFF' + csvData); // Add UTF-8 BOM for Excel compatibility
  } catch (err) {
    res.status(500).json({ success: false, error: errorMessage(err) });
  }
});

// Socket.io connections also touch saved passwords (run-full-scan), so they
// require the same local token, passed via the connection handshake auth.
io.use((socket, next) => {
  const token = socket.handshake.auth && socket.handshake.auth.token;
  if (!token || !tokensMatch(token)) {
    return next(new Error('Unauthorized: missing or invalid token'));
  }
  next();
});

// Real-time Socket.io connections & terminal logging
io.on('connection', (socket) => {
  console.log('⚡ FiWi V2 Web Client connected:', socket.id);

  let pingInterval = null;

  socket.on('start-ping-monitor', () => {
    if (pingInterval) clearInterval(pingInterval);

    socket.emit('log', { text: '[~] Real-time latency monitor started...\n' });

    pingInterval = setInterval(async () => {
      try {
        const res8 = await pingHost('8.8.8.8');
        const res1 = await pingHost('1.1.1.1');
        socket.emit('ping-update', {
          timestamp: new Date().toLocaleTimeString(),
          google: res8.latency,
          cloudflare: res1.latency
        });
      } catch (e) {
        // Silent catch for disconnects
      }
    }, 3000);
  });

  socket.on('stop-ping-monitor', () => {
    if (pingInterval) {
      clearInterval(pingInterval);
      pingInterval = null;
    }
  });

  socket.on('run-full-scan', async () => {
    socket.emit('log', { text: '[~] Initiating full system Wi-Fi & network audit...\n' });
    try {
      socket.emit('log', { text: '[1/4] Fetching saved Wi-Fi profiles & passwords...\n' });
      const profiles = await getAllSavedProfilesDetails();
      socket.emit('log', { text: `[✓] Found ${profiles.length} saved profiles.\n` });

      socket.emit('log', { text: '[2/4] Querying active interface status...\n' });
      const active = await getActiveInterface();
      socket.emit('log', { text: `[✓] Active Network: ${active.ssid || 'Disconnected'} (${active.signal || '0%'})\n` });

      socket.emit('log', { text: '[3/4] Scanning nearby Wi-Fi spectrum...\n' });
      const nearby = await scanNearbyNetworks();
      socket.emit('log', { text: `[✓] Discovered ${nearby.totalNetworks} in-range networks.\n` });

      socket.emit('log', { text: '[4/4] Executing security vulnerability audit...\n' });
      const audit = await runSecurityAudit();
      socket.emit('log', { text: `[✓] Audit Complete. Health Score: ${audit.score}/100 (${audit.grade})\n` });

      socket.emit('scan-complete', { profiles, active, nearby, audit });
    } catch (e) {
      socket.emit('log', { text: `[ERROR] Scan failed: ${e.message}\n`, error: true });
    }
  });

  socket.on('disconnect', () => {
    if (pingInterval) clearInterval(pingInterval);
    console.log('Client disconnected:', socket.id);
  });
});

// Report malformed JSON and other middleware errors as JSON instead of
// allowing Express to emit an HTML stack trace.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500 ? err.status : 500;
  res.status(status).json({ success: false, error: status < 500 ? 'Invalid request body' : 'Unexpected server error' });
});

// Fallback to index.html for React SPA router
app.use((req, res) => {
  res.sendFile(path.join(__dirname, '../client/dist/index.html'));
});

// Only bind the port / start the cron job when this file is run directly
// (`node server/index.js`), not when it's `require()`d by tests — this lets
// tests import `app` with supertest without opening a real socket or
// scheduling background jobs.
if (require.main === module) {
  // Bind to loopback only: this server exposes plaintext Wi-Fi passwords and
  // must never be reachable from other machines on the network.
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`====================================================`);
    console.log(` 📶 FiWi V2 Server running on http://localhost:${PORT}`);
    console.log(` 🔑 Local access token (send as X-DatHex-Token header):`);
    console.log(`    ${AUTH_TOKEN}`);
    console.log(`    (also written to server/.local-token)`);
    console.log(`====================================================`);
  });

  // Background Cron Job for Wi-Fi Security & Status Check (Runs every 1 hour)
  cron.schedule('0 * * * *', async () => {
    console.log('[Background Audit] Checking Wi-Fi security...');
    try {
      const audit = await runSecurityAudit();
      if (audit.issues.length > 0) {
        notifier.notify({
          title: 'FiWi V2 - Security Alert',
          message: `Found ${audit.issues.length} potential security issues on your saved Wi-Fi networks!`,
          appID: 'FiWi V2'
        });
      }
    } catch (e) {
      console.error('[Background Audit] Failed:', errorMessage(e));
    }
  });
}

module.exports = { app, server, io, AUTH_TOKEN, ALLOWED_ORIGIN };
