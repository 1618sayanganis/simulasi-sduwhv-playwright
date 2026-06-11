// @ts-check
const { test, expect } = require('@playwright/test');

// ── Credentials & Fake Data ────────────────────────────────────────────
// Loaded from .env (via dotenv in playwright.config.js)
const EMAIL = process.env.EMAIL || 'ifailamir@gmail.com';
const PASSWORD = process.env.PASSWORD || EMAIL;

const FAKE_PROFILE = {
  fullName: 'Budi Santoso Pratama',
  passportNumber: 'E5124528',
  gender: 'male',            // 'male' | 'female'
  birthPlace: 'Jakarta',
  birthDate: '1995-03-15',   // format YYYY-MM-DD
};

// ── Helpers ─────────────────────────────────────────────────────────────

/**
 * Dismiss any popup/modal that appears by clicking its X (close) button.
 * Silently continues if no popup is found.
 * @param {import('@playwright/test').Page} page
 */
async function dismissPopupIfPresent(page) {
  // Wait a moment for popup to potentially appear
  await page.waitForTimeout(2_000);

  // Try multiple common close-button selectors
  const closeSelectors = [
    'button:has(svg) >> nth=0',                        // generic icon button
    'button.absolute',                                 // absolutely positioned close btn
    '[aria-label="Close"]',                            // accessible close
    '[aria-label="close"]',
  ];

  // First, try to find an X/close button near the top-right of any modal/overlay
  // The popup shown has an "×" character or SVG X at top-right
  const closeButton = page.locator(
    'div.fixed button, div.absolute button, .modal button, [class*="overlay"] button, [class*="popup"] button'
  ).first();

  try {
    await closeButton.waitFor({ state: 'visible', timeout: 3_000 });
    await closeButton.click();
    console.log('🔕 Popup dismissed');
    await page.waitForTimeout(500);
  } catch {
    // No popup found — that's fine
    console.log('ℹ️  No popup detected');
  }
}

// ── Test ────────────────────────────────────────────────────────────────

test.describe('SDUWHV Registration & Login Flow', () => {

  test('should register a new account and login', async ({ page }) => {

    // ━━━ Step 1: Navigate to homepage ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    await test.step('Navigate to homepage', async () => {
      await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await page.waitForLoadState('load');
    });

    // ━━━ Step 1.5: Dismiss popup if it appears ━━━━━━━━━━━━━━━━━━━━━━━━
    await test.step('Dismiss popup if present', async () => {
      await dismissPopupIfPresent(page);
    });

    // ━━━ Step 2: Click "Ajukan Permohonan" button ━━━━━━━━━━━━━━━━━━━━━
    await test.step('Click Ajukan Permohonan', async () => {
      // Use the title attribute for exact match — avoids FAQ buttons that also contain the text
      const ajukanButton = page.locator('button[title="Lanjutkan ke halaman aplikasi"]');
      await ajukanButton.scrollIntoViewIfNeeded();
      await ajukanButton.click();
      await page.waitForLoadState('domcontentloaded');
    });

    // ━━━ Step 2.5: Dismiss popup again (may reappear on new page) ━━━━━
    await test.step('Dismiss popup if present (after navigation)', async () => {
      await dismissPopupIfPresent(page);
    });

    // ━━━ Step 3: Click "Buat Akun" link ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    await test.step('Click Buat Akun', async () => {
      const buatAkunLink = page.getByRole('link', { name: 'Buat Akun' });
      await buatAkunLink.waitFor({ state: 'visible', timeout: 15_000 });
      await buatAkunLink.click();

      // Wait for registration form to render (SPA client-side routing)
      await page.locator('h1', { hasText: 'Daftar Akun' })
        .waitFor({ state: 'visible', timeout: 15_000 });
    });

    // ━━━ Step 4: Fill Registration Form ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    await test.step('Fill registration form', async () => {

      // Email
      await page.locator('#email').fill(EMAIL);

      // Nama Lengkap
      await page.locator('#full_name').fill(FAKE_PROFILE.fullName);

      // Nomor Paspor
      await page.locator('#passport_number').fill(FAKE_PROFILE.passportNumber);

      // Jenis Kelamin (radio button)
      await page.locator(`input[type="radio"][value="${FAKE_PROFILE.gender}"]`).check();

      // Tempat Lahir
      await page.locator('#birth_place').fill(FAKE_PROFILE.birthPlace);

      // Tanggal Lahir
      await page.locator('#birth_date').fill(FAKE_PROFILE.birthDate);

      // Password
      await page.locator('#password').fill(PASSWORD);

      // Konfirmasi Password
      await page.locator('#confirmPassword').fill(PASSWORD);

      // Centang Syarat & Ketentuan
      await page.locator('#terms').check();
    });

    // ━━━ Step 5: Submit Registration ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    await test.step('Submit Daftar Akun', async () => {
      const submitButton = page.locator('button[type="submit"]', { hasText: 'Daftar Akun' });
      await submitButton.click();

      // Wait for redirect to login page after successful registration
      await page.locator('text=Login').first()
        .waitFor({ state: 'visible', timeout: 15_000 });
    });

    // ━━━ Step 6: Login with registered credentials ━━━━━━━━━━━━━━━━━━━━
    await test.step('Login with registered credentials', async () => {
      // Dismiss popup if it appears on login page
      await dismissPopupIfPresent(page);

      // Wait for login form fields
      const emailInput = page.locator('#email, input[type="email"]').first();
      await emailInput.waitFor({ state: 'visible', timeout: 10_000 });

      // Fill email
      await emailInput.fill(EMAIL);

      // Fill password
      const passwordInput = page.locator('#password, input[type="password"]').first();
      await passwordInput.fill(PASSWORD);

      // Click Login button
      const loginButton = page.locator('button', { hasText: /login/i });
      await loginButton.click();

      // Wait for successful login
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(3_000);
      console.log('✅ Login completed. Current URL:', page.url());
    });
  });
});
