// Measuring: with the laser, by typing, the start page and Quick measure.

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { installFakeLaser } from './fake-bluetooth';
import { FRAME_1887, FRAME_4998 } from './helpers';

test.use({ locale: 'de-DE' });

test('measures with a laser, groups by room and calculates the area', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Laser verbinden' }).click();
  await expect(page.locator('#status')).toHaveText('Verbunden mit UD 50C test');
  // AutoSync must be switched on so the laser button sends values.
  expect(await page.evaluate(() => (window as any).__laser.writes)).toEqual([[0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a]]);

  await page.getByLabel('Stelle').fill('Küche');
  await page.evaluate((f) => (window as any).__laser.emit(f), FRAME_1887);
  await page.evaluate((f) => (window as any).__laser.emit(f), FRAME_4998);
  await expect(page.locator('#live')).toHaveText('4,998 m');
  await expect(page.getByRole('heading', { name: 'Küche' })).toBeVisible();

  await page.getByRole('button', { name: 'Messen' }).click();
  await expect(page.locator('#live')).toHaveText('2,343 m');

  await page.getByLabel('1,887 m auswählen').check();
  await page.getByLabel('4,998 m auswählen').check();
  await expect(page.locator('#calc')).toContainText('9,43 m²');
  await expect(page.locator('#calc')).toContainText('13,770 m');
});

test('works without Bluetooth by typing values, and keeps them after reload', async ({ page }) => {
  await page.goto('/#measure/survey');
  await expect(page.getByText('Safari auf iPhone')).toBeVisible();
  await page.getByLabel('Länge', { exact: true }).fill('342 cm');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(page.locator('#live')).toHaveText('3,420 m');
  await page.getByLabel('Notiz 3,420 m').fill('Breite');
  await page.reload();
  await expect(page.getByLabel('Notiz 3,420 m')).toHaveValue('Breite');

  await page.getByRole('button', { name: '3,420 m löschen' }).click();
  await expect(page.getByText('Noch keine Messungen')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByLabel('Notiz 3,420 m')).toHaveValue('Breite');
});

test('has no accessibility violations', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/#measure/survey');
  await page.getByText('Wert eintippen').click();
  await page.getByLabel('Länge', { exact: true }).fill('2,5');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('opens on a start page as in Ablago and measures quickly without a project', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/');
  // The first time: ways in, the tour first (second hands-on test, #44), and text size and look right here.
  await expect(page.locator('#start-ways .tile').first()).toHaveText(/^\s*Neu hier\? Kurzer Rundgang/);
  await expect(page.getByRole('button', { name: 'Erstes Projekt anlegen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ohne Laser ausprobieren' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Gut lesbar?' })).toBeVisible();
  await page.locator('#way-connect').click();
  await expect(page.getByRole('link', { name: /Laser verbunden: UD 50C test/ })).toBeVisible();

  // A reading on the start page goes to Quick measure, which opens.
  await page.evaluate((f) => (window as any).__laser.emit(f), FRAME_1887);
  await expect(page.getByRole('heading', { name: 'Schnell messen', level: 2 })).toBeVisible();
  await expect(page.locator('#live')).toHaveText('1,887 m');
  await page.evaluate((f) => (window as any).__laser.emit(f), FRAME_4998);
  await expect(page.getByLabel('4,998 m auswählen')).toBeVisible();

  // Assign the chosen one to a survey, with undo right there.
  await page.getByLabel('4,998 m auswählen').check();
  await page.getByRole('button', { name: 'Ausgewählte zuordnen' }).click();
  await expect(page.getByText('1 Messung nach „Raum 1“ verschoben.')).toBeVisible();
  await expect(page.getByLabel('4,998 m auswählen')).toHaveCount(0);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByLabel('4,998 m auswählen')).toBeVisible();
  await page.getByRole('button', { name: 'Alle zuordnen' }).click();
  await expect(page.getByText('2 Messungen nach „Raum 1“ verschoben.')).toBeVisible();

  // The start page: tiles with one number each and the surveys measured last.
  await page.goto('/#measure');
  await expect(page.locator('#start-tiles')).toContainText('Schnell messen✓ Nichts offen');
  await expect(page.locator('#start-tiles')).toContainText('Heute gemessen2');
  await expect(page.locator('#recent-list')).toContainText('Raum 1');
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
  await page.getByRole('link', { name: /^Raum 1/ }).click();
  await expect(page.getByRole('heading', { name: 'Raum 1', level: 2 })).toBeVisible();
});
