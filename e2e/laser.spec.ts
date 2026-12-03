// The laser: its family, diagnostics, a lost or wrong device, Your devices, connecting by itself, the way on an iPhone.

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { installFakeLaser } from './fake-bluetooth';
import { FRAME_1887, FRAME_4998, isMobileLayout } from './helpers';

test.use({ locale: 'de-DE' });

test('names the laser family when the browser reports no device name', async ({ page }) => {
  await page.addInitScript(installFakeLaser, { nameless: true });
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Laser verbinden' }).click();
  await expect(page.locator('#status')).toHaveText('Verbunden mit Bosch PLR / GLM / UD');
});

test('shows diagnostics in the workbench and fills the issue report', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Laser verbinden' }).click();
  await page.evaluate((f) => (window as any).__laser.emit(f), FRAME_1887);
  await page.getByRole('link', { name: 'Werkbank' }).click();
  await page.getByRole('link', { name: 'Diagnose', exact: true }).click();

  const facts = page.locator('#diag-facts');
  await expect(facts).toContainText('Bluetooth eingeschaltet');
  await expect(facts).toContainText('UD 50C test');
  await expect(facts).toContainText('0000fde8-0000-1000-8000-00805f9b34fb');
  await expect(facts).toContainText('writeWithoutResponse, notify');
  await expect(page.locator('#diag-log')).toContainText('C0 55 02 01 00 1A');
  await expect(page.locator('#diag-log')).toContainText('1.8871 m');

  const href = await page.getByRole('link', { name: 'Mein Laser wird nicht unterstützt' }).getAttribute('href');
  const mail = await page.getByRole('link', { name: 'Per E-Mail senden (ohne GitHub-Konto)' }).getAttribute('href');
  expect(mail).toMatch(/^mailto:devices@laserlog\.de\?subject=laserlog%20report&body=laserlog%20diagnostics/);
  const url = new URL(href!);
  expect(url.searchParams.get('template')).toBe('2-device.yml');
  expect(url.searchParams.get('diagnostics')).toContain('Device family:    Bosch PLR / GLM / UD (bosch)');

  // The help link: in the header bar, on every screen.
  await expect(page.locator('#help')).toHaveAttribute('href', './help/de/guide/');
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('narrows down an unknown laser: lists its services and records what it sends', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/#workbench/diagnostics');
  await page.getByRole('button', { name: 'Eingrenzen' }).click();
  await expect(page.getByText('Aufnahme läuft')).toBeVisible();
  await expect(page.locator('#probe-steps li[aria-current="step"]')).toContainText('Messen und melden');
  expect(await page.evaluate(() => (window as any).__laser.requests[0].acceptAllDevices)).toBe(true);
  await page.evaluate((f) => (window as any).__laser.emit(f), FRAME_4998);
  await page.getByRole('button', { name: 'Aufnahme beenden' }).click();
  await expect(page.getByText('Fertig.')).toBeVisible();
  const log = page.locator('#diag-log');
  await expect(log).toContainText('service 0000fde8-0000-1000-8000-00805f9b34fb');
  await expect(log).toContainText('characteristic 02a6c0d2-0451-4000-b000-fb3210111989 (writeWithoutResponse, notify)');
  await expect(log).toContainText('C0 55 10 06 00 4B');
});

test('shows a lost laser as a red banner below the header bar, in German, with Connect again', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Laser verbinden' }).click();
  await expect(page.locator('#status')).toHaveText('Verbunden mit UD 50C test');
  await page.evaluate(() => (window as any).__laser.drop());
  // laserlog tries four times with a growing pause (0.6 + 1.2 + 1.8 + 2.4 s) before it gives up.
  const banner = page.getByRole('alert').filter({ hasText: 'Verbindung zum Laser verloren.' });
  await expect(banner).toBeVisible({ timeout: 10_000 });
  await expect(banner).toContainText('Schalte Bluetooth am Laser ein');
  await expect(banner.getByRole('button', { name: 'Neu verbinden' })).toBeVisible();
  await expect(page.locator('#status')).toHaveText('Getrennt');
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);

  // Connect again where you are: the same laser without the chooser, the survey stays open.
  await page.evaluate(() => (window as any).__laser.wake());
  await banner.getByRole('button', { name: 'Neu verbinden' }).click();
  await expect(page.locator('#status')).toHaveText('Verbunden mit UD 50C test');
  await expect(banner).toBeHidden();
  expect(page.url()).toContain('#measure/survey');
  expect(await page.evaluate(() => (window as any).__laser.requests.length)).toBe(1);

  await page.evaluate(() => (window as any).__laser.drop());
  await expect(banner).toBeVisible({ timeout: 10_000 });
  await banner.getByRole('button', { name: 'OK' }).click();
  await expect(banner).toBeHidden();
});

test('says in the banner when the chosen device is not a supported laser', async ({ page }) => {
  await page.addInitScript(installFakeLaser, { noService: true });
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Laser verbinden' }).click();
  const banner = page.locator('#laser-problem');
  await expect(banner).toContainText('Dieses Gerät ist kein unterstützter Laser.');
  await banner.getByRole('link', { name: 'Details in der Werkbank' }).click();
  await expect(page.locator('#diag-log')).toContainText('no supported laser-meter service');
});

test('has one place for the laser on the left, with its state as a dot and in words', async ({ page, isMobile }) => {
  test.skip(isMobile, 'On a phone the survey card keeps "Connect laser".');
  await page.addInitScript(installFakeLaser);
  await page.goto('/#measure/survey');
  const entry = page.locator('#laser-entry');
  await expect(entry).toHaveAccessibleName('Laser verbinden');
  await expect(page.locator('#laser-entry-state')).toHaveText('Nicht verbunden');
  await expect(page.locator('#connect')).toBeHidden();
  await entry.click();
  await expect(entry).toHaveAccessibleName('UD 50C test');
  await expect(page.locator('#laser-entry-dot')).toHaveAttribute('data-state', 'connected');
  await expect(page.getByRole('button', { name: 'Messen' })).toBeVisible();

  // Pressed again: disconnect and the diagnostics.
  await entry.click();
  await expect(entry).toHaveAttribute('aria-expanded', 'true');
  await page.locator('#laser-entry-disconnect').click();
  await expect(page.locator('#laser-entry-state')).toHaveText('Getrennt');
  await expect(entry).toHaveAccessibleName('Laser verbinden');

  // With the left column collapsed, the survey card offers to connect again.
  await page.getByRole('separator', { name: 'Projekte einklappen' }).click();
  await expect(page.locator('#connect')).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('remembers the laser under Your devices and connects it by itself where the browser can', async ({ page }) => {
  await page.addInitScript(installFakeLaser, { remembers: true });
  await page.goto('/#measure/survey');
  await page.locator(isMobileLayout(page) ? '#connect' : '#laser-entry').click();
  await expect(page.locator('#status')).toHaveText('Verbunden mit UD 50C test');
  await page.goto('/#workbench/devices');
  await expect(page.locator('#known-list')).toContainText('UD 50C test');
  const sw = page.getByRole('switch', { name: /Bekannten Laser von selbst verbinden/ });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(sw).toContainText('An');

  // Next visit: no chooser, the laser connects as soon as it shows up.
  await page.reload();
  await expect(page.locator('#status')).toHaveText('Verbunden mit UD 50C test');
  expect(await page.evaluate(() => (window as any).__laser.requests.length)).toBe(0);

  await page.getByRole('button', { name: 'UD 50C test vergessen' }).click();
  await expect(page.locator('#known-empty')).toBeVisible();
  await page.locator('#known-status').getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.locator('#known-list')).toContainText('UD 50C test');
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('says honestly when the browser cannot connect a known laser by itself', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/#workbench/devices');
  await expect(page.getByRole('switch', { name: /Bekannten Laser/ })).toBeDisabled();
  await expect(page.locator('#auto-hint')).toContainText('noch nicht von selbst');
  // chrome:// cannot be linked: the exact entry name and the address to copy, step by step.
  await expect(page.getByText('Use the new permissions backend for Web Bluetooth')).toBeVisible();
  await expect(page.locator('#auto-flag')).toHaveText('chrome://flags/#enable-web-bluetooth-new-permissions-backend');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Adresse kopieren' }).click();
  await expect(page.getByText('Kopiert. Füge sie in die Adresszeile')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('chrome://flags/#enable-web-bluetooth-new-permissions-backend');
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('shows the way to Bluetooth on an iPhone: Bluefy and this address, in two taps', async ({ browser }) => {
  const context = await browser.newContext({
    locale: 'de-DE',
    viewport: { width: 390, height: 844 },
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/158.0.8127.88 Mobile/15E148 Safari/604.1',
  });
  const page = await context.newPage();
  await page.goto('/#measure/survey');
  const way = page.locator('#ios-way');
  await expect(way).toContainText('kostenlosen App Bluefy');
  await expect(page.locator('#unsupported')).toBeHidden();
  // Two taps: the App Store, then the address to paste in Bluefy.
  await expect(page.getByRole('link', { name: 'Bluefy im App Store laden' })).toHaveAttribute('href', 'https://apps.apple.com/app/id1492822055');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'Adresse dieser Seite kopieren' }).click();
  await expect(way).toContainText('Kopiert. Jetzt Bluefy öffnen');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^http:\/\/localhost:4173\//);
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
  await context.close();
});
