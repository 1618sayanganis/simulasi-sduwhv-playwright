// @ts-check
'use strict';

const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const path = require('path');
const { config } = require('dotenv');

config();

// ── Configuration ──────────────────────────────────────────────
const PORT = parseInt(process.env.SERVER_PORT || '3000', 10);
const BUTTON_HOUR = parseInt(process.env.BUTTON_SHOW_HOUR || '9', 10);
const BUTTON_MINUTE = parseInt(process.env.BUTTON_SHOW_MINUTE || '0', 10);
const DURATION_MINUTES = parseInt(process.env.BUTTON_DURATION_MINUTES || '10', 10);
const TIMEZONE = process.env.TIMEZONE || 'Asia/Jakarta';
const BUTTON_DELAY_SECONDS = parseInt(process.env.BUTTON_DELAY_SECONDS || '0', 10);
const TRIGGER_VISIBLE_DURATION_SECONDS = parseInt(process.env.TRIGGER_VISIBLE_DURATION_SECONDS || '60', 10);
const BUTTON_TEXT = process.env.BUTTON_TEXT || 'Ajukan Permohonan';

// ── Dynamic Trigger State ──────────────────────────────────────
// Mutable state that allows the button to be triggered dynamically.
// When set, overrides the time-window schedule.
const triggerState = {
  /** @type {number|null} Epoch ms when button becomes visible */
  showAt: null,
  /** @type {number|null} Epoch ms when button hides again */
  hideAt: null,
};

// ── Helpers ────────────────────────────────────────────────────

/**
 * Get the current date/time in the configured timezone.
 * @returns {Date} Date object adjusted for display (note: internal UTC is used for logic)
 */
function getNowInTimezone() {
  return new Date(
    new Date().toLocaleString('en-US', { timeZone: TIMEZONE })
  );
}

/**
 * Determine if the "Ajukan Permohonan" button should be visible right now.
 * Checks dynamic trigger first, falls back to time-window schedule.
 * @returns {{ isVisible: boolean, currentTime: string, windowStart: string, windowEnd: string, mode: string, triggerRemainingMs: number }}
 */
function getButtonVisibility() {
  const now = getNowInTimezone();
  const nowEpoch = Date.now();
  const currentHour = now.getHours();
  const currentMinute = now.getMinutes();
  const currentSecond = now.getSeconds();

  const formatTime = (h, m, s) =>
    typeof s === 'number'
      ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
      : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

  // ── Check dynamic trigger first ────────────────────────────
  if (triggerState.showAt !== null) {
    const triggerVisible = nowEpoch >= triggerState.showAt && nowEpoch < triggerState.hideAt;
    const triggerWaiting = nowEpoch < triggerState.showAt;
    const triggerRemainingMs = triggerWaiting
      ? triggerState.showAt - nowEpoch
      : 0;

    if (triggerVisible) {
      return {
        isVisible: true,
        currentTime: formatTime(currentHour, currentMinute, currentSecond),
        windowStart: 'TRIGGER',
        windowEnd: new Date(triggerState.hideAt).toLocaleTimeString('id-ID', { timeZone: TIMEZONE }),
        mode: 'trigger',
        triggerRemainingMs: 0,
      };
    }

    if (triggerWaiting) {
      return {
        isVisible: false,
        currentTime: formatTime(currentHour, currentMinute, currentSecond),
        windowStart: new Date(triggerState.showAt).toLocaleTimeString('id-ID', { timeZone: TIMEZONE }),
        windowEnd: new Date(triggerState.hideAt).toLocaleTimeString('id-ID', { timeZone: TIMEZONE }),
        mode: 'trigger-waiting',
        triggerRemainingMs,
      };
    }

    // Trigger expired — clear it and fall through to schedule
    triggerState.showAt = null;
    triggerState.hideAt = null;
  }

  // ── Fall back to time-window schedule ───────────────────────
  const totalMinutesNow = currentHour * 60 + currentMinute;
  const windowStartMinutes = BUTTON_HOUR * 60 + BUTTON_MINUTE;
  const windowEndMinutes = windowStartMinutes + DURATION_MINUTES;

  const isVisible = totalMinutesNow >= windowStartMinutes && totalMinutesNow < windowEndMinutes;

  return {
    isVisible,
    currentTime: formatTime(currentHour, currentMinute, currentSecond),
    windowStart: formatTime(BUTTON_HOUR, BUTTON_MINUTE),
    windowEnd: formatTime(
      Math.floor(windowEndMinutes / 60),
      windowEndMinutes % 60
    ),
    mode: 'schedule',
    triggerRemainingMs: 0,
  };
}

/**
 * Set a dynamic trigger to show the button after `delaySec` seconds.
 * @param {number} delaySec — seconds from now until button appears
 * @param {number} [durationSec] — how long the button stays visible
 */
function setTrigger(delaySec, durationSec = TRIGGER_VISIBLE_DURATION_SECONDS) {
  const nowEpoch = Date.now();
  triggerState.showAt = nowEpoch + delaySec * 1000;
  triggerState.hideAt = triggerState.showAt + durationSec * 1000;

  const showTime = new Date(triggerState.showAt).toLocaleTimeString('id-ID', { timeZone: TIMEZONE });
  const hideTime = new Date(triggerState.hideAt).toLocaleTimeString('id-ID', { timeZone: TIMEZONE });

  console.log('');
  console.log(`  ⏱️  TRIGGER SET: Tombol muncul dalam ${delaySec} detik`);
  console.log(`  📍 Muncul : ${showTime} WIB`);
  console.log(`  📍 Hilang : ${hideTime} WIB (durasi ${durationSec}s)`);
  console.log('');

  // Start console countdown
  startConsoleCountdown(delaySec);
}

/**
 * Generate a deterministic-looking UUID v4.
 * @returns {string}
 */
function generatePermohonanId() {
  return crypto.randomUUID();
}

// ── Express App ────────────────────────────────────────────────

const app = express();
app.use(cookieParser());
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── Routes ─────────────────────────────────────────────────────

/**
 * GET / — Main page. Shows button only within the scheduled time window.
 */
app.get('/', (_req, res) => {
  const { isVisible, currentTime, windowStart, windowEnd } = getButtonVisibility();
  const now = getNowInTimezone();

  // Calculate next window for countdown
  let nextWindowMs = 0;
  if (!isVisible) {
    const todayStart = new Date(now);
    todayStart.setHours(BUTTON_HOUR, BUTTON_MINUTE, 0, 0);

    if (now >= todayStart) {
      // Window already passed today — next is tomorrow
      todayStart.setDate(todayStart.getDate() + 1);
    }
    nextWindowMs = todayStart.getTime() - now.getTime();
  }

  res.type('html').send(buildMainPage({
    isVisible,
    currentTime,
    windowStart,
    windowEnd,
    nextWindowMs,
  }));
});

/**
 * POST /api/ajukan — Called when the button is clicked.
 * Generates a UUID, sets cookies, and redirects to the formulir page.
 */
app.post('/api/ajukan', (_req, res) => {
  const { isVisible } = getButtonVisibility();

  if (!isVisible) {
    return res.status(403).json({
      error: 'Tombol tidak tersedia saat ini. Silakan coba di jam yang ditentukan.',
    });
  }

  const permohonanId = generatePermohonanId();
  const sessionId = crypto.randomBytes(16).toString('hex');

  // Set cookies (like real SDUWHV would)
  res.cookie('session_id', sessionId, { httpOnly: false, maxAge: 86400000 });
  res.cookie('permohonan_id', permohonanId, { httpOnly: false, maxAge: 86400000 });
  res.cookie('submitted_at', new Date().toISOString(), { httpOnly: false, maxAge: 86400000 });

  res.redirect(`/permohonan/formulir/${permohonanId}`);
});

/**
 * GET /permohonan/formulir/:uuid — Success page after clicking the button.
 */
app.get('/permohonan/formulir/:uuid', (req, res) => {
  const { uuid } = req.params;
  res.type('html').send(buildFormulirPage(uuid));
});

/**
 * GET /api/status — JSON endpoint for bot to check button visibility.
 */
app.get('/api/status', (_req, res) => {
  res.json(getButtonVisibility());
});

/**
 * POST /api/trigger — Dynamically schedule when the button appears.
 * Query params:
 *   delay  — seconds from now until button appears (required)
 *   duration — how long button stays visible in seconds (default: 60)
 *
 * Examples:
 *   curl -X POST "http://localhost:3000/api/trigger?delay=15"
 *   curl -X POST "http://localhost:3000/api/trigger?delay=60&duration=30"
 */
app.post('/api/trigger', (req, res) => {
  const delaySec = parseInt(req.query.delay, 10);
  const durationSec = parseInt(req.query.duration || String(TRIGGER_VISIBLE_DURATION_SECONDS), 10);

  if (isNaN(delaySec) || delaySec < 0) {
    return res.status(400).json({
      error: 'Parameter "delay" wajib dan harus angka >= 0. Contoh: /api/trigger?delay=15',
    });
  }

  setTrigger(delaySec, durationSec);

  const showAt = new Date(triggerState.showAt).toLocaleTimeString('id-ID', { timeZone: TIMEZONE });
  const hideAt = new Date(triggerState.hideAt).toLocaleTimeString('id-ID', { timeZone: TIMEZONE });

  res.json({
    message: `Tombol akan muncul dalam ${delaySec} detik`,
    showAt,
    hideAt,
    delaySec,
    durationSec,
  });
});

/**
 * POST /api/trigger/cancel — Cancel any pending trigger.
 */
app.post('/api/trigger/cancel', (_req, res) => {
  triggerState.showAt = null;
  triggerState.hideAt = null;
  console.log('  ❌ Trigger dibatalkan');
  res.json({ message: 'Trigger dibatalkan' });
});

// ── HTML Builders ──────────────────────────────────────────────

/**
 * Build the main page HTML with or without the button.
 * @param {{ isVisible: boolean, currentTime: string, windowStart: string, windowEnd: string, nextWindowMs: number }} opts
 * @returns {string}
 */
function buildMainPage({ isVisible, currentTime, windowStart, windowEnd, nextWindowMs }) {
  const countdownScript = !isVisible
    ? `
    <script>
      let remaining = ${nextWindowMs};
      const countdownEl = document.getElementById('countdown');
      const interval = setInterval(() => {
        remaining -= 1000;
        if (remaining <= 0) {
          clearInterval(interval);
          location.reload();
          return;
        }
        const hours = Math.floor(remaining / 3600000);
        const mins = Math.floor((remaining % 3600000) / 60000);
        const secs = Math.floor((remaining % 60000) / 1000);
        countdownEl.textContent =
          String(hours).padStart(2, '0') + ':' +
          String(mins).padStart(2, '0') + ':' +
          String(secs).padStart(2, '0');
      }, 1000);
    </script>`
    : `
    <script>
      // Auto-refresh when window closes
      const windowEndMinutes = ${BUTTON_HOUR * 60 + BUTTON_MINUTE + DURATION_MINUTES};
      const checkInterval = setInterval(() => {
        const now = new Date();
        const nowMinutes = now.getHours() * 60 + now.getMinutes();
        if (nowMinutes >= windowEndMinutes) {
          clearInterval(checkInterval);
          location.reload();
        }
      }, 5000);
    </script>`;

  const buttonHtml = isVisible
    ? `
      <div class="button-container pulse-glow">
        <form action="/api/ajukan" method="POST">
          <button type="submit" id="btn-ajukan" class="btn-ajukan" title="${BUTTON_TEXT}">
            ${BUTTON_TEXT}
          </button>
        </form>
        <p class="window-info">⏰ Tombol tersedia sampai jam <strong>${windowEnd} WIB</strong></p>
      </div>`
    : `
      <div class="countdown-container">
        <p class="waiting-text">⏳ Tombol "${BUTTON_TEXT}" belum tersedia</p>
        <p class="schedule-info">Jadwal: Setiap hari jam <strong>${windowStart} – ${windowEnd} WIB</strong></p>
        <div class="countdown-box">
          <span class="countdown-label">Muncul dalam</span>
          <span id="countdown" class="countdown-timer">--:--:--</span>
        </div>
      </div>`;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SDUWHV - Sistem Daftar Ulang WHV</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: 'Inter', system-ui, sans-serif;
      background: linear-gradient(135deg, #0a1628 0%, #1a2744 50%, #0d1f3c 100%);
      color: #e2e8f0;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    header {
      width: 100%;
      background: linear-gradient(90deg, #1e3a5f 0%, #2c5282 50%, #1e3a5f 100%);
      border-bottom: 3px solid #3182ce;
      padding: 1rem 2rem;
      text-align: center;
      box-shadow: 0 4px 20px rgba(0,0,0,0.4);
    }

    header h1 {
      font-size: 1.5rem;
      font-weight: 800;
      color: #fff;
      letter-spacing: 2px;
      text-transform: uppercase;
    }

    header p {
      font-size: 0.85rem;
      color: #90cdf4;
      margin-top: 0.25rem;
    }

    .logo-bar {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 1rem;
      margin-bottom: 0.5rem;
    }

    .logo-bar .emblem {
      width: 48px;
      height: 48px;
      background: linear-gradient(135deg, #ecc94b, #d69e2e);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 1.5rem;
      font-weight: 800;
      color: #1a365d;
      box-shadow: 0 2px 10px rgba(236, 201, 75, 0.3);
    }

    main {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 3rem 1.5rem;
      max-width: 600px;
      width: 100%;
    }

    .status-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem 1.25rem;
      border-radius: 50px;
      font-size: 0.85rem;
      font-weight: 600;
      margin-bottom: 2rem;
    }

    .status-badge.active {
      background: rgba(72, 187, 120, 0.15);
      color: #68d391;
      border: 1px solid rgba(72, 187, 120, 0.3);
    }

    .status-badge.inactive {
      background: rgba(245, 101, 101, 0.15);
      color: #fc8181;
      border: 1px solid rgba(245, 101, 101, 0.3);
    }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      animation: blink 1.5s ease-in-out infinite;
    }

    .status-badge.active .status-dot { background: #68d391; }
    .status-badge.inactive .status-dot { background: #fc8181; }

    @keyframes blink {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.3; }
    }

    .time-display {
      font-size: 0.9rem;
      color: #a0aec0;
      margin-bottom: 1.5rem;
    }

    /* ── Button Styles ──────────────────────── */
    .button-container {
      text-align: center;
    }

    .btn-ajukan {
      background: linear-gradient(135deg, #38a169 0%, #2f855a 100%);
      color: white;
      border: none;
      padding: 1.25rem 3rem;
      font-size: 1.3rem;
      font-weight: 700;
      border-radius: 12px;
      cursor: pointer;
      transition: all 0.3s ease;
      box-shadow: 0 8px 30px rgba(56, 161, 105, 0.4);
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }

    .btn-ajukan:hover {
      transform: translateY(-2px);
      box-shadow: 0 12px 40px rgba(56, 161, 105, 0.6);
      background: linear-gradient(135deg, #48bb78 0%, #38a169 100%);
    }

    .btn-ajukan:active {
      transform: translateY(0);
    }

    .pulse-glow {
      animation: pulseGlow 2s ease-in-out infinite;
    }

    @keyframes pulseGlow {
      0%, 100% { filter: drop-shadow(0 0 0px rgba(56, 161, 105, 0)); }
      50% { filter: drop-shadow(0 0 20px rgba(56, 161, 105, 0.5)); }
    }

    .window-info {
      margin-top: 1.25rem;
      font-size: 0.85rem;
      color: #90cdf4;
    }

    /* ── Countdown Styles ──────────────────── */
    .countdown-container {
      text-align: center;
    }

    .waiting-text {
      font-size: 1.1rem;
      font-weight: 600;
      color: #e2e8f0;
      margin-bottom: 0.5rem;
    }

    .schedule-info {
      font-size: 0.85rem;
      color: #a0aec0;
      margin-bottom: 2rem;
    }

    .countdown-box {
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 16px;
      padding: 2rem 3rem;
      backdrop-filter: blur(10px);
    }

    .countdown-label {
      display: block;
      font-size: 0.8rem;
      color: #a0aec0;
      text-transform: uppercase;
      letter-spacing: 2px;
      margin-bottom: 0.75rem;
    }

    .countdown-timer {
      font-size: 3rem;
      font-weight: 800;
      color: #63b3ed;
      font-variant-numeric: tabular-nums;
      letter-spacing: 4px;
    }

    footer {
      width: 100%;
      text-align: center;
      padding: 1.5rem;
      font-size: 0.75rem;
      color: #4a5568;
      border-top: 1px solid rgba(255,255,255,0.05);
    }
  </style>
</head>
<body>
  <header>
    <div class="logo-bar">
      <div class="emblem">🇮🇩</div>
      <div>
        <h1>SDUWHV</h1>
        <p>Sistem Daftar Ulang Working Holiday Visa</p>
      </div>
    </div>
  </header>

  <main>
    <div class="status-badge ${isVisible ? 'active' : 'inactive'}">
      <span class="status-dot"></span>
      ${isVisible ? 'Pendaftaran Dibuka' : 'Pendaftaran Ditutup'}
    </div>

    <p class="time-display">Waktu saat ini: <strong>${currentTime} WIB</strong></p>

    ${buttonHtml}
  </main>

  <footer>
    &copy; 2026 Simulasi SDUWHV — Untuk keperluan testing otomasi saja.
  </footer>

  ${countdownScript}
</body>
</html>`;
}

/**
 * Build the formulir success page.
 * @param {string} uuid
 * @returns {string}
 */
function buildFormulirPage(uuid) {
  const now = getNowInTimezone();
  const timestamp = now.toLocaleString('id-ID', {
    timeZone: TIMEZONE,
    dateStyle: 'full',
    timeStyle: 'medium',
  });

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Formulir Permohonan - SDUWHV</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: 'Inter', system-ui, sans-serif;
      background: linear-gradient(135deg, #0a1628 0%, #1a2744 50%, #0d1f3c 100%);
      color: #e2e8f0;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    header {
      width: 100%;
      background: linear-gradient(90deg, #1e3a5f 0%, #2c5282 50%, #1e3a5f 100%);
      border-bottom: 3px solid #3182ce;
      padding: 1rem 2rem;
      text-align: center;
      box-shadow: 0 4px 20px rgba(0,0,0,0.4);
    }

    header h1 {
      font-size: 1.3rem;
      font-weight: 800;
      color: #fff;
      letter-spacing: 2px;
      text-transform: uppercase;
    }

    main {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: 3rem 1.5rem;
      max-width: 650px;
      width: 100%;
    }

    .success-icon {
      width: 80px;
      height: 80px;
      background: linear-gradient(135deg, #38a169, #2f855a);
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 2.5rem;
      margin-bottom: 1.5rem;
      box-shadow: 0 8px 30px rgba(56, 161, 105, 0.3);
      animation: scaleIn 0.5s ease-out;
    }

    @keyframes scaleIn {
      from { transform: scale(0); opacity: 0; }
      to { transform: scale(1); opacity: 1; }
    }

    .success-title {
      font-size: 1.5rem;
      font-weight: 700;
      margin-bottom: 0.5rem;
      color: #68d391;
    }

    .success-subtitle {
      font-size: 0.9rem;
      color: #a0aec0;
      margin-bottom: 2rem;
    }

    .detail-card {
      width: 100%;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 16px;
      padding: 2rem;
      backdrop-filter: blur(10px);
    }

    .detail-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      padding: 0.75rem 0;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
    }

    .detail-row:last-child { border-bottom: none; }

    .detail-label {
      font-size: 0.8rem;
      color: #a0aec0;
      text-transform: uppercase;
      letter-spacing: 1px;
      flex-shrink: 0;
    }

    .detail-value {
      font-size: 0.9rem;
      font-weight: 600;
      color: #e2e8f0;
      text-align: right;
      word-break: break-all;
    }

    .detail-value.uuid {
      color: #63b3ed;
      font-family: 'Courier New', monospace;
      font-size: 0.85rem;
    }

    .url-display {
      margin-top: 1.5rem;
      padding: 1rem;
      background: rgba(0,0,0,0.3);
      border-radius: 8px;
      font-family: 'Courier New', monospace;
      font-size: 0.8rem;
      color: #90cdf4;
      word-break: break-all;
      border: 1px solid rgba(99, 179, 237, 0.2);
    }

    footer {
      width: 100%;
      text-align: center;
      padding: 1.5rem;
      font-size: 0.75rem;
      color: #4a5568;
      border-top: 1px solid rgba(255,255,255,0.05);
    }
  </style>
</head>
<body>
  <header>
    <h1>SDUWHV — Formulir Permohonan</h1>
  </header>

  <main>
    <div class="success-icon">✅</div>
    <h2 class="success-title">Permohonan Berhasil Diajukan</h2>
    <p class="success-subtitle">Simpan ID permohonan Anda untuk referensi di masa depan.</p>

    <div class="detail-card">
      <div class="detail-row">
        <span class="detail-label">ID Permohonan</span>
        <span class="detail-value uuid" id="permohonan-id">${uuid}</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Status</span>
        <span class="detail-value" style="color: #68d391;">Diajukan</span>
      </div>
      <div class="detail-row">
        <span class="detail-label">Waktu</span>
        <span class="detail-value">${timestamp}</span>
      </div>
    </div>

    <div class="url-display" id="current-url">
      <script>document.getElementById('current-url').textContent = window.location.href;</script>
    </div>
  </main>

  <footer>
    &copy; 2026 Simulasi SDUWHV — Untuk keperluan testing otomasi saja.
  </footer>

  <script>
    // Store data in localStorage for bot to capture
    localStorage.setItem('permohonan_id', '${uuid}');
    localStorage.setItem('submitted_at', '${new Date().toISOString()}');
    localStorage.setItem('formulir_url', window.location.href);
  </script>
</body>
</html>`;
}

// ── Console Countdown ──────────────────────────────────────────

let countdownInterval = null;

/**
 * Display a live countdown in the terminal until the button appears.
 * @param {number} totalSeconds
 */
function startConsoleCountdown(totalSeconds) {
  // Clear any existing countdown
  if (countdownInterval) clearInterval(countdownInterval);

  let remaining = totalSeconds;

  countdownInterval = setInterval(() => {
    remaining--;

    if (remaining <= 0) {
      clearInterval(countdownInterval);
      countdownInterval = null;
      console.log('  🟢 ════════════════════════════════════');
      console.log('  🟢  TOMBOL SEKARANG VISIBLE!');
      console.log('  🟢 ════════════════════════════════════');
      console.log('');
      return;
    }

    // Only log at meaningful intervals to avoid spam
    const shouldLog =
      remaining <= 5 ||
      (remaining <= 30 && remaining % 5 === 0) ||
      (remaining <= 60 && remaining % 10 === 0) ||
      remaining % 30 === 0;

    if (shouldLog) {
      console.log(`  ⏳ Tombol muncul dalam ${remaining} detik...`);
    }
  }, 1000);
}

// ── Start Server ───────────────────────────────────────────────

app.listen(PORT, () => {
  const { isVisible, currentTime, windowStart, windowEnd } = getButtonVisibility();
  console.log('');
  console.log('╔═══════════════════════════════════════════════════════════════╗');
  console.log('║         🇮🇩  SDUWHV SIMULATOR — Bot A (Server)  🇮🇩            ║');
  console.log('╠═══════════════════════════════════════════════════════════════╣');
  console.log(`║  Server     : http://localhost:${PORT}`);
  console.log(`║  Timezone   : ${TIMEZONE}`);
  console.log(`║  Waktu      : ${currentTime} WIB`);
  console.log(`║  Schedule   : ${windowStart} – ${windowEnd} WIB`);
  console.log(`║  Tombol     : ${isVisible ? '🟢 VISIBLE' : '🔴 HIDDEN'}`);
  console.log('║');
  console.log('║  📡 Dynamic Trigger:');
  console.log(`║  curl -X POST "http://localhost:${PORT}/api/trigger?delay=15"`);
  console.log(`║  curl -X POST "http://localhost:${PORT}/api/trigger?delay=60&duration=30"`);
  console.log('╚═══════════════════════════════════════════════════════════════╝');
  console.log('');

  // If BUTTON_DELAY_SECONDS is set in .env, auto-trigger on startup
  if (BUTTON_DELAY_SECONDS > 0) {
    setTrigger(BUTTON_DELAY_SECONDS);
  }
});
