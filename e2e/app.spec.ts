import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { installFakeLaser } from './fake-bluetooth';

// AutoSync frame from a real Universal Distance 50C: 1.8871 m.
const FRAME_1887 = [0xc0, 0x55, 0x10, 0x06, 0x00, 0x49, 0x00, 0x21, 0x8e, 0xf1, 0x3f, 0, 0, 0, 0, 0, 0, 0, 0, 0x34];
const FRAME_4998 = [0xc0, 0x55, 0x10, 0x06, 0x00, 0x4b, 0x00, 0x28, 0xed, 0x9f, 0x40, 0, 0, 0, 0, 0, 0, 0, 0, 0xd4];

test.use({ locale: 'de-DE' });

test('measures with a laser, groups by room and calculates the area', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/');
  await page.getByRole('button', { name: 'Laser verbinden' }).click();
  await expect(page.locator('#status')).toHaveText('Verbunden mit UD 50C test');
  // AutoSync must be switched on so the laser button sends values.
  expect(await page.evaluate(() => (window as any).__laser.writes)).toEqual([[0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a]]);

  await page.getByLabel('Raum').fill('Küche');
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
  await page.goto('/');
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
  await page.goto('/');
  await page.getByText('Wert eintippen').click();
  await page.getByLabel('Länge', { exact: true }).fill('2,5');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('has Measure and Workbench in the header bar, with display options and delete all with undo', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Länge', { exact: true }).fill('1,5');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await page.getByText('Darstellung', { exact: true }).click();
  await page.getByRole('button', { name: 'Hoher Kontrast' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast');
  await expect(page.getByRole('button', { name: 'Hoher Kontrast' })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'Werkbank' }).click();
  await expect(page.getByRole('heading', { name: 'Werkbank', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Alle Messungen löschen' }).click();
  await expect(page.getByText('Alle Messungen gelöscht.')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await page.getByRole('link', { name: 'Messen' }).click();
  await expect(page.locator('#live')).toHaveText('1,500 m');
});

for (const theme of ['Dunkel', 'Hoher Kontrast']) {
  test(`has no accessibility violations in "${theme}" with the Display menu open`, async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Länge', { exact: true }).fill('2,5');
    await page.getByRole('button', { name: 'Hinzufügen' }).click();
    await page.getByText('Darstellung', { exact: true }).click();
    await page.getByRole('button', { name: theme }).click();
    await expect(page.getByRole('button', { name: theme })).toHaveAttribute('aria-pressed', 'true');
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations).toEqual([]);
  });
}
