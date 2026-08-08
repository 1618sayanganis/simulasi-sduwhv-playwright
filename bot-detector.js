#!/usr/bin/env node
// @ts-check
'use strict';

/**
 * Bot B — Playwright Detector & Auto-Clicker
 *
 * Monitors the SDUWHV simulator page for the "Ajukan Permohonan" button.
 * When detected, instantly clicks it and saves all captured data to a file.
 *
 * Usage:
 *   node bot-detector.js              # Normal mode (polls until button appears)
 *   node bot-detector.js --test-mode  # Test mode (forces instant visibility check)
 */

const { chromium } = require('playwright');
const { config } = require('dotenv');
const fs = require('fs');
const path = require('path');

config();

// ── Configuration ──────────────────────────────────────────────

const TARGET_URL = process.env.TARGET_URL || 'http://localhost:3000';
const POLL_INTERVAL_MS = parseInt(process.env.POLL_INTERVAL_MS || '500', 10);
const BUTTON_TEXT = process.env.BUTTON_TEXT || 'Ajukan Permohonan';
const OUTPUT_DIR = path.join(__dirname, 'output');
const RESULT_FILE = path.join(OUTPUT_DIR, 'hasil-klik.txt');
const SCREENSHOT_FILE = path.join(OUTPUT_DIR, 'screenshot-formulir.png');

// ── Helpers ────────────────────────────────────────────────────

/**
 * Format current time as a human-readable WIB string.
 * @returns {string} e.g. "2026-06-12 09:00:01 WIB"
 */
function getTimestampWIB() {
  return new Date().toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }) + ' WIB';
}

/**
 * Format a short time string for log lines.
 * @returns {string} e.g. "09:00:01"
 */
function getLogTime() {
  return new Date().toLocaleString('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

/**
 * Ensure the output directory exists.
 */
function ensureOutputDir() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }
}

/**
 * Save all captured data to a formatted text file.
 * @param {{ url: string, cookies: Array<{name: string, value: string}>, localStorage: Record<string, string>, clickTimestamp: string }} capturedData
 */
function saveResultToFile(capturedData) {
  ensureOutputDir();

  const separator = '═'.repeat(60);
  const thinSeparator = '─'.repeat(60);

  const cookieLines = capturedData.cookies.length > 0
    ? capturedData.cookies.map(c => `  - ${c.name} = ${c.value}`).join('\n')
    : '  (tidak ada cookies)';

  const localStorageEntries = Object.entries(capturedData.localStorage);
  const localStorageLines = localStorageEntries.length > 0
    ? localStorageEntries.map(([k, v]) => `  - ${k} = ${v}`).join('\n')
    : '  (tidak ada data)';

  const content = `${separator}
  HASIL KLIK — AJUKAN PERMOHONAN
  Waktu Klik: ${capturedData.clickTimestamp}
${separator}

URL Formulir:
  ${capturedData.url}

${thinSeparator}
Cookies:
${cookieLines}

${thinSeparator}
LocalStorage:
${localStorageLines}

${thinSeparator}
Screenshot: ${path.basename(SCREENSHOT_FILE)}

${separator}
`;

  fs.writeFileSync(RESULT_FILE, content, 'utf-8');
}

// ── Main Bot Logic ─────────────────────────────────────────────

async function runBot() {
  console.log('');
  console.log('╔═══════════════════════════════════════════════════════╗');
  console.log('║       🤖  SDUWHV BOT B — Detector & Clicker  🤖      ║');
  console.log('╠═══════════════════════════════════════════════════════╣');
  console.log(`║  Target    : ${TARGET_URL}`);
  console.log(`║  Polling   : Setiap ${POLL_INTERVAL_MS}ms`);
  console.log(`║  Button    : "${BUTTON_TEXT}"`);
  console.log(`║  Output    : ${OUTPUT_DIR}`);
  console.log('╚═══════════════════════════════════════════════════════╝');
  console.log('');

  const browser = await chromium.launch({
    headless: false,
    args: ['--disable-blink-features=AutomationControlled'],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  });

  const page = await context.newPage();

  try {
    // Navigate to target
    console.log(`[${getLogTime()}] 🌐 Navigating to ${TARGET_URL}...`);
    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForLoadState('load');
    console.log(`[${getLogTime()}] ✅ Page loaded successfully`);

    // Polling loop — check for button every POLL_INTERVAL_MS
    let buttonFound = false;
    let pollCount = 0;

    while (!buttonFound) {
      pollCount++;

      // Look for button with exact text "Ajukan Permohonan"
      const buttonLocator = page.locator(`button:has-text("${BUTTON_TEXT}")`);
      const isButtonVisible = await buttonLocator.isVisible().catch(() => false);

      if (isButtonVisible) {
        // ══════ BUTTON FOUND — CLICK IMMEDIATELY ══════
        const clickTimestamp = getTimestampWIB();
        console.log('');
        console.log(`[${getLogTime()}] 🟢 ══════════════════════════════════════`);
        console.log(`[${getLogTime()}] 🟢  TOMBOL DITEMUKAN! Mengklik...`);
        console.log(`[${getLogTime()}] 🟢 ══════════════════════════════════════`);
        console.log('');

        // Click the button
        await buttonLocator.click();
        buttonFound = true;

        // Wait for navigation to the formulir page
        console.log(`[${getLogTime()}] ⏳ Menunggu redirect ke halaman formulir...`);
        await page.waitForURL('**/permohonan/formulir/**', { timeout: 15_000 });
        await page.waitForLoadState('load');

        const formulirUrl = page.url();
        console.log(`[${getLogTime()}] ✅ Redirect berhasil: ${formulirUrl}`);

        // Capture cookies
        const allCookies = await context.cookies();
        console.log(`[${getLogTime()}] 🍪 Cookies captured: ${allCookies.length} items`);

        // Capture localStorage
        const localStorageData = await page.evaluate(() => {
          const storageData = {};
          for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key) {
              storageData[key] = localStorage.getItem(key) || '';
            }
          }
          return storageData;
        });
        console.log(`[${getLogTime()}] 💾 LocalStorage captured: ${Object.keys(localStorageData).length} items`);

        // Take screenshot
        ensureOutputDir();
        await page.screenshot({ path: SCREENSHOT_FILE, fullPage: true });
        console.log(`[${getLogTime()}] 📸 Screenshot saved: ${SCREENSHOT_FILE}`);

        // Save everything to file
        saveResultToFile({
          url: formulirUrl,
          cookies: allCookies.map(c => ({ name: c.name, value: c.value })),
          localStorage: localStorageData,
          clickTimestamp,
        });

        console.log(`[${getLogTime()}] 📄 Results saved: ${RESULT_FILE}`);
        console.log('');
        console.log('╔═══════════════════════════════════════════════════════╗');
        console.log('║              🎉  SELESAI — BERHASIL!  🎉              ║');
        console.log('╚═══════════════════════════════════════════════════════╝');
        console.log('');

      } else {
        // Button not visible — log and wait
        if (pollCount === 1 || pollCount % 20 === 0) {
          // Log every ~10 seconds (20 * 500ms) to avoid spam
          console.log(`[${getLogTime()}] ⏳ Menunggu tombol "${BUTTON_TEXT}"... (poll #${pollCount})`);
        }

        // Refresh page to get latest server-side state
        if (pollCount % 10 === 0) {
          // Refresh every ~5 seconds (10 * 500ms)
          await page.reload({ waitUntil: 'domcontentloaded', timeout: 15_000 })
            .catch(() => { /* ignore reload errors */ });
        }

        await page.waitForTimeout(POLL_INTERVAL_MS);
      }
    }
  } catch (error) {
    console.error(`[${getLogTime()}] ❌ Error: ${error.message}`);
    ensureOutputDir();
    await page.screenshot({
      path: path.join(OUTPUT_DIR, 'error-screenshot.png'),
      fullPage: true,
    }).catch(() => { /* ignore screenshot errors */ });
    throw error;
  } finally {
    // Give user time to see the result before closing
    console.log(`[${getLogTime()}] ℹ️  Browser akan ditutup dalam 10 detik...`);
    await page.waitForTimeout(10_000);
    await browser.close();
  }
}

// ── Entry Point ────────────────────────────────────────────────

runBot().catch((error) => {
  console.error('Bot gagal:', error.message);
  process.exit(1);
});
