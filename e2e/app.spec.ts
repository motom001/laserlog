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
  await page.getByRole('link', { name: 'Deine Daten' }).click();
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

test('names the laser family when the browser reports no device name', async ({ page }) => {
  await page.addInitScript(installFakeLaser, { nameless: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Laser verbinden' }).click();
  await expect(page.locator('#status')).toHaveText('Verbunden mit Bosch PLR / GLM / UD');
});

test('shows diagnostics in the workbench and fills the issue report', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/');
  await page.getByRole('button', { name: 'Laser verbinden' }).click();
  await page.evaluate((f) => (window as any).__laser.emit(f), FRAME_1887);
  await page.getByRole('link', { name: 'Werkbank' }).click();
  await page.getByRole('link', { name: 'Geräte und Diagnose' }).click();

  const facts = page.locator('#diag-facts');
  await expect(facts).toContainText('Bluetooth eingeschaltet');
  await expect(facts).toContainText('UD 50C test');
  await expect(facts).toContainText('0000fde8-0000-1000-8000-00805f9b34fb');
  await expect(facts).toContainText('writeWithoutResponse, notify');
  await expect(page.locator('#diag-log')).toContainText('C0 55 02 01 00 1A');
  await expect(page.locator('#diag-log')).toContainText('1.8871 m');

  const href = await page.getByRole('link', { name: 'Mein Laser wird nicht unterstützt' }).getAttribute('href');
  const url = new URL(href!);
  expect(url.searchParams.get('template')).toBe('2-device.yml');
  expect(url.searchParams.get('diagnostics')).toContain('Device family:    Bosch PLR / GLM / UD (bosch)');

  await expect(page.getByRole('link', { name: 'Hilfe' })).toHaveAttribute('href', './help/de/guide/');
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('narrows down an unknown laser: lists its services and records what it sends', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/#workbench/laser');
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

test('notices a new version and reloads under a fresh address', async ({ page }) => {
  let files: string[] | null = null;
  await page.route('**/version.json*', async (route) => {
    if (!files) return route.continue();
    await route.fulfill({ json: { build: 'next', files } });
  });
  await page.goto('/#workbench');
  // The build of this page: no bar.
  await expect(page.locator('#update')).toBeHidden();

  // A new build arrives while the page is open; it looks again when the page comes back into view.
  files = ['assets/index-new.js', 'assets/index-new.css'];
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Eine neue Version von laserlog ist da.')).toBeVisible();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations).toEqual([]);

  await page.getByRole('button', { name: 'Seite neu laden' }).click();
  await expect(page).toHaveURL(/\?v=next#workbench$/);
});

test('keeps projects and surveys in three columns, as in Ablago', async ({ page, isMobile }) => {
  await page.goto('/');
  await page.getByLabel('Länge', { exact: true }).fill('2,5');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(page.getByRole('heading', { name: 'Aufmaß 1', level: 2 })).toBeVisible();

  // A second survey in the same project starts empty; the first keeps its value.
  if (isMobile) await page.getByRole('link', { name: 'Projekt 1' }).click();
  await page.getByRole('button', { name: '+ Aufmaß' }).click();
  await expect(page.getByRole('heading', { name: 'Aufmaß 2', level: 2 })).toBeVisible();
  await expect(page.getByText('Noch keine Messungen')).toBeVisible();
  await page.getByRole('button', { name: 'Umbenennen' }).last().click();
  await page.getByLabel('Name des Aufmaßes').fill('Obergeschoss');
  await page.getByLabel('Name des Aufmaßes').press('Enter');
  await expect(page.getByRole('heading', { name: 'Obergeschoss', level: 2 })).toBeVisible();

  if (isMobile) {
    // One column at a time, with the way back at the top.
    await page.getByRole('link', { name: 'Projekt 1' }).click();
    await expect(page.getByRole('heading', { name: 'Obergeschoss', level: 2 })).toBeHidden();
  }
  await page.getByRole('link', { name: /^Aufmaß 1/ }).click();
  await expect(page.locator('#live')).toHaveText('2,500 m');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Aufmaß 1', level: 2 })).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('moves and collapses the columns with the grips', async ({ page, isMobile }) => {
  test.skip(isMobile, 'On a phone there is one column at a time, without grips.');
  await page.goto('/');
  const left = page.getByRole('separator', { name: 'Projekte einklappen' });
  const width = async () => (await page.locator('#page-measure .column.left').boundingBox())!.width;
  const before = await width();
  await left.focus();
  await page.keyboard.press('ArrowRight');
  expect(await width()).toBe(before + 20);
  await page.keyboard.press('Home');
  expect(await width()).toBe(before);

  // Dragging changes the width, a short click collapses; the tab opens the column again.
  const box = (await left.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  expect(await width()).toBe(before + 60);
  await left.click();
  await expect(page.getByRole('button', { name: 'Projekte aufklappen' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Projekte' })).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: 'Projekte aufklappen' }).click();
  await expect(page.getByRole('heading', { name: 'Projekte' })).toBeVisible();

  // The survey on the right collapses into a tab with its name and opens again with a new survey.
  await page.getByRole('separator', { name: 'Aufmaß einklappen' }).click();
  await expect(page.getByRole('button', { name: 'Aufmaß „Aufmaß 1“ aufklappen' })).toBeVisible();
  await page.getByRole('button', { name: '+ Aufmaß' }).click();
  await expect(page.getByRole('heading', { name: 'Aufmaß 2', level: 2 })).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('shows a lost laser as a red banner below the header bar, in German, with Connect again', async ({ page }) => {
  await page.addInitScript(installFakeLaser);
  await page.goto('/');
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
  await banner.getByRole('button', { name: 'OK' }).click();
  await expect(banner).toBeHidden();
});

test('says in the banner when the chosen device is not a supported laser', async ({ page }) => {
  await page.addInitScript(installFakeLaser, { noService: true });
  await page.goto('/');
  await page.getByRole('button', { name: 'Laser verbinden' }).click();
  const banner = page.locator('#laser-problem');
  await expect(banner).toContainText('Dieses Gerät ist kein unterstützter Laser.');
  await banner.getByRole('link', { name: 'Details in der Werkbank' }).click();
  await expect(page.locator('#diag-log')).toContainText('no supported laser-meter service');
});

test('has one place for the laser on the left, with its state as a dot and in words', async ({ page, isMobile }) => {
  test.skip(isMobile, 'On a phone the survey card keeps "Connect laser".');
  await page.addInitScript(installFakeLaser);
  await page.goto('/');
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
