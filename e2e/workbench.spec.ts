// Header bar, settings and their contrast, a new version, backup and import, the version shown.

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openDisplay } from './helpers';

test.use({ locale: 'de-DE' });

test('has Measure and Workbench in the header bar, with display options and delete all with undo', async ({ page }) => {
  await page.goto('/#measure/survey');
  await page.getByLabel('Länge', { exact: true }).fill('1,5');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await openDisplay(page);
  await page.getByRole('button', { name: 'Hoher Kontrast' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'contrast');
  await expect(page.getByRole('button', { name: 'Hoher Kontrast' })).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#area-workbench').click();
  await expect(page.getByRole('heading', { name: 'Werkbank', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Deine Daten' }).click();
  await page.getByRole('button', { name: 'Alle Messungen löschen' }).click();
  await expect(page.getByText('Alle Messungen gelöscht.')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await page.getByRole('link', { name: 'Messen' }).click();
  await expect(page.locator('#live')).toHaveText('1,500 m');
});

for (const theme of ['Dunkel', 'Hoher Kontrast']) {
  test(`has no accessibility violations in "${theme}" in the settings`, async ({ page }) => {
    await page.goto('/#measure/survey');
    await page.getByLabel('Länge', { exact: true }).fill('2,5');
    await page.getByRole('button', { name: 'Hinzufügen' }).click();
    await openDisplay(page);
    await page.getByRole('button', { name: theme }).click();
    await expect(page.getByRole('button', { name: theme })).toHaveAttribute('aria-pressed', 'true');
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(result.violations).toEqual([]);
  });
}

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

test('keeps the header bar in one line on a phone, with only help at the right; export lives in the Workbench', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'On wider screens there is room anyway.');
  await page.goto('/');
  const bar = await page.locator('.appbar').boundingBox();
  expect(bar!.height).toBeLessThan(80);
  await expect(page.locator('#help')).toBeVisible();
  await expect(page.locator('.appbar details')).toHaveCount(0);
  await page.locator('#area-workbench').click();
  await page.getByRole('link', { name: 'Deine Daten' }).click();
  await expect(page.getByRole('button', { name: 'CSV herunterladen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Alles als laserlog-Datei sichern' })).toBeVisible();
});

test('saves everything as a laserlog file and loads it back, with undo', async ({ page }) => {
  await page.goto('/#measure/survey');
  await page.getByLabel('Länge', { exact: true }).fill('3,42');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await page.goto('/#workbench/data');
  await page.getByLabel('Name oder Firma').fill('Meisterbetrieb');
  // A 1 × 1 PNG as logo: shown as preview, kept, and removable.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const logoChooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Logo wählen' }).click();
  await (await logoChooser).setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByText('Logo gespeichert.')).toBeVisible();
  await expect(page.locator('#logo-preview')).toBeVisible();
  await expect(page.locator('#logo-preview')).toHaveAttribute('src', /^blob:/);
  await expect(page.locator('#data-summary')).toHaveText('1 Projekt · 1 Raum · 1 Messung · 0 Geräte');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Alles als laserlog-Datei sichern' }).click()]);
  const text = await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString('utf8'));
  const file = JSON.parse(text);
  expect(file).toMatchObject({ format: 'laserlog', version: 1, data: { profile: { title: 'Meisterbetrieb' } } });
  expect(file.data.items[0].meters).toBeCloseTo(3.42);

  // Load a different file: it replaces everything; Undo brings it back.
  file.data.items = [];
  file.data.profile.title = 'Andere Firma';
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'laserlog-Datei laden' }).click();
  await (await chooser).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await expect(page.locator('#backup-status')).toContainText('Geladen: 1 Projekt · 1 Raum · 0 Messungen · 0 Geräte.');
  await expect(page.getByLabel('Name oder Firma')).toHaveValue('Andere Firma');
  await page.locator('#backup-status').getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByLabel('Name oder Firma')).toHaveValue('Meisterbetrieb');
  await expect(page.locator('#data-summary')).toHaveText('1 Projekt · 1 Raum · 1 Messung · 0 Geräte');

  const bad = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'laserlog-Datei laden' }).click();
  await (await bad).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.locator('#backup-status')).toContainText('Das ist keine laserlog-Datei.');
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('says which version runs, with its commit linked on GitHub, also in the diagnostics report', async ({ page }) => {
  await page.goto('/#workbench/about');
  await expect(page.locator('#app-version')).toContainText(/Version vom \d+\. \S+ \d{4} um \d\d:\d\d Uhr/);
  const commit = page.locator('#app-commit');
  await expect(commit).toHaveText(/^[0-9a-f]{7}$/);
  await expect(commit).toHaveAttribute('href', /^https:\/\/github\.com\/motom001\/laserlog\/commit\/[0-9a-f]{40}$/);
  const short = await commit.textContent();
  await page.goto('/#workbench/diagnostics');
  await expect(page.locator('#diag-facts')).toContainText(`commit ${short}`);
  const issue = new URL((await page.locator('#report-problem').getAttribute('href'))!);
  expect(issue.searchParams.get('diagnostics')).toContain(`App:              laserlog 0.1.0, commit ${short} of `);
});
