import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { installFakeLaser } from './fake-bluetooth';

// AutoSync frame from a real Universal Distance 50C: 1.8871 m.
const FRAME_1887 = [0xc0, 0x55, 0x10, 0x06, 0x00, 0x49, 0x00, 0x21, 0x8e, 0xf1, 0x3f, 0, 0, 0, 0, 0, 0, 0, 0, 0x34];
const FRAME_4998 = [0xc0, 0x55, 0x10, 0x06, 0x00, 0x4b, 0x00, 0x28, 0xed, 0x9f, 0x40, 0, 0, 0, 0, 0, 0, 0, 0, 0xd4];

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

/** Display: the settings in the Workbench (decision L17: only help at the top right). */
async function openDisplay(page: import('@playwright/test').Page) {
  await page.locator('#area-workbench').click();
  await page.getByRole('link', { name: 'Einstellungen', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Einstellungen', level: 2 })).toBeVisible();
}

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

test('creates projects and rooms with a name and a rough size, the first one straight away', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Erstes Projekt anlegen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Neues Projekt' });
  await expect(page.getByLabel('Wie soll es heißen?')).toBeFocused();
  await dialog.getByRole('button', { name: 'Unsere Wohnung' }).click();
  await dialog.getByRole('button', { name: 'Anlegen' }).click();

  // Straight on to the first room: the rough size before the name, Enter goes on from field to field.
  const room = page.getByRole('dialog', { name: 'Der erste Raum' });
  await expect(room).toContainText('In „Unsere Wohnung“.');
  await expect(room.getByLabel('Länge')).toBeFocused();
  await room.getByLabel('Länge').fill('5,5');
  await room.getByLabel('Länge').press('Enter');
  await expect(room.getByLabel('Breite')).toBeFocused();
  await room.getByLabel('Breite').fill('4');
  await room.getByLabel('Breite').press('Enter');
  await room.getByRole('button', { name: 'Küche' }).click();
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations).toEqual([]);
  await page.getByLabel('Welcher Raum ist es?').press('Enter');
  await expect(page.getByRole('heading', { name: 'Küche', level: 2 })).toBeVisible();

  // The untouched default project took the name: only one project.
  await page.goto('/#measure/projects');
  await expect(page.locator('#project-list > li:not(.project-panel-row)')).toHaveCount(1);
  await expect(page.getByRole('link', { name: /^Unsere Wohnung/ })).toBeVisible();
  // Editing shows the description and the size typed before.
  await page.getByRole('button', { name: 'Mehr zu Küche' }).click();
  await page.getByRole('menuitem', { name: 'Bearbeiten' }).click();
  const edit = page.getByRole('dialog', { name: 'Raum bearbeiten' });
  await expect(edit.getByLabel('Länge')).toHaveValue('5,5');
  await expect(edit.getByLabel('Breite')).toHaveValue('4');
  await edit.getByLabel('Beschreibung').fill('Fliesen neu');
  await edit.getByRole('button', { name: 'Speichern' }).click();
  await expect(edit).toHaveCount(0);
  // The dialog's close event comes a moment after it closed.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('laserlog.v1') ?? '{}').surveys?.[0])).toMatchObject({ name: 'Küche', note: 'Fliesen neu', size: { a: 5.5, b: 4 } });
});

test('deletes projects and rooms with undo, from the menu and by swiping', async ({ page }) => {
  await page.goto('/#measure/projects');
  // A second project; cancelled, its first room keeps "Raum 1".
  await page.getByRole('button', { name: '+ Projekt' }).click();
  await page.getByLabel('Wie soll es heißen?').fill('Haus');
  await page.getByLabel('Wie soll es heißen?').press('Enter');
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page.getByRole('heading', { name: 'Raum 1', level: 2 })).toBeVisible();

  // "⋯" behind the entry: the list shows what happened and Undo, with the keyboard on it.
  await page.goto('/#measure/projects');
  await page.getByRole('button', { name: 'Mehr zu Haus' }).click();
  await page.getByRole('menuitem', { name: 'Löschen' }).click();
  await expect(page.getByText('Projekt „Haus“ gelöscht.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeFocused();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByRole('link', { name: /^Haus/ })).toBeVisible();

  // Swipe with a finger: to the left deletes, to the right adds a room.
  await page.goto('/#measure/projects');
  const swipe = async (name: RegExp, dx: number) => {
    const link = page.getByRole('link', { name });
    const box = (await link.boundingBox())!;
    const at = { pointerType: 'touch', isPrimary: true, pointerId: 7, clientY: box.y + box.height / 2 };
    await link.dispatchEvent('pointerdown', { ...at, clientX: box.x + box.width / 2 });
    await link.dispatchEvent('pointermove', { ...at, clientX: box.x + box.width / 2 + dx / 2 });
    await link.dispatchEvent('pointermove', { ...at, clientX: box.x + box.width / 2 + dx });
    await link.dispatchEvent('pointerup', { ...at, clientX: box.x + box.width / 2 + dx });
  };
  await swipe(/^Haus/, -180);
  await expect(page.getByText('Projekt „Haus“ gelöscht.')).toBeVisible();
  await swipe(/^Projekt 1/, 180);
  await page.getByRole('button', { name: 'Raum anlegen' }).click();
  await expect(page.getByRole('heading', { name: 'Raum 2', level: 2 })).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('keeps projects and rooms side by side in two columns, as a tree on a phone', async ({ page, isMobile }) => {
  await page.goto('/#measure/survey');
  await page.getByLabel('Länge', { exact: true }).fill('2,5');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(page.getByRole('heading', { name: 'Raum 1', level: 2 })).toBeVisible();

  // A second room in the same project starts empty; the first keeps its value.
  if (isMobile) await page.getByRole('link', { name: 'Projekt 1' }).click();
  await page.getByRole('button', { name: '+ Raum' }).click();
  await page.getByLabel('Welcher Raum ist es?').fill('Obergeschoss');
  await page.getByRole('button', { name: 'Raum anlegen' }).click();
  await expect(page.getByRole('heading', { name: 'Obergeschoss', level: 2 })).toBeVisible();
  await expect(page.getByText('Noch keine Messungen')).toBeVisible();
  await page.getByRole('button', { name: 'Raum bearbeiten' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Dachgeschoss');
  await page.getByLabel('Name', { exact: true }).press('Enter');
  await page.getByLabel('Beschreibung').press('Enter');
  await expect(page.getByRole('heading', { name: 'Dachgeschoss', level: 2 })).toBeVisible();

  if (isMobile) {
    // One column at a time: the way back leads to the project's overview; "☰ Navigation" to
    // the list, where the project is open as a tree.
    await page.getByRole('link', { name: 'Projekt 1' }).click();
    await expect(page.getByRole('heading', { name: 'Dachgeschoss', level: 2 })).toBeHidden();
    await expect(page.getByRole('heading', { name: 'Projekt 1', level: 2 })).toBeVisible();
    await page.locator('#project-page .back').click();
    await expect(page.getByRole('link', { name: /^Dachgeschoss/ })).toBeVisible();
  }
  await page.getByRole('link', { name: /^Raum 1/ }).click();
  await expect(page.locator('#live')).toHaveText('2,500 m');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Raum 1', level: 2 })).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('moves and collapses the columns with the grips', async ({ page, isMobile }) => {
  test.skip(isMobile, 'On a phone there is one column at a time, without grips.');
  await page.goto('/#measure/survey');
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

  // Two columns: the project's rooms stand below it on the left, the room takes the rest.
  await expect(page.getByRole('separator', { name: 'Raum einklappen' })).toHaveCount(0);
  await expect(page.locator('#page-measure .column.middle')).toBeHidden();
  await page.locator('#page-measure .column.left').getByRole('button', { name: '+ Raum' }).click();
  await page.getByRole('button', { name: 'Raum anlegen' }).click();
  await expect(page.getByRole('heading', { name: 'Raum 2', level: 2 })).toBeAttached();
  await expect(page.locator('#page-measure .column.left').getByRole('link', { name: /^Raum 2/ })).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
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

function isMobileLayout(page: import('@playwright/test').Page) {
  return (page.viewportSize()?.width ?? 1280) <= 820;
}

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

/** The room sketch (milestone "Sketch and check"), as in the mockup Thomas tried. */
const tagValue = async (page: import('@playwright/test').Page, name: string) => {
  const label = (await page.getByRole('button', { name: new RegExp(`^${name},`) }).getAttribute('aria-label')) ?? '';
  return Number(label.split(', ')[1]!.replace(' m', '').replace(',', '.'));
};

test('sketches a room, measures it wall by wall with the laser and by hand, and places a window', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(installFakeLaser);
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Skizze', exact: true }).click();
  await expect(page.getByText('Zum Beginnen skizziere den Raum')).toBeVisible();
  await page.getByRole('button', { name: 'Beispiel zeichnen' }).click();
  await expect(page.locator('#sk-ask-text')).toHaveText('Erkannt: L-Form. Passt das so?');
  await page.getByRole('button', { name: 'Passt', exact: true }).click();
  await expect(page.locator('#sk-ask')).toBeHidden();

  // Full screen: the sketch fills the window, the panel stays below it; Esc ends it.
  await page.getByRole('button', { name: 'Vollbild' }).click();
  const box = (await page.locator('#sketch').boundingBox())!;
  const size = page.viewportSize()!;
  expect(Math.round(box.width)).toBe(size.width);
  expect(Math.round(box.height)).toBe(size.height);
  await expect(page.getByRole('button', { name: 'Übernehmen' })).toBeVisible();
  // Only the pieces, a small ✕ and one slim line (second hands-on test, #48); setting in a piece keeps it.
  await expect(page.getByRole('button', { name: 'Vollbild beenden' })).toHaveText(/✕/);
  await expect(page.getByRole('button', { name: 'Beispiel zeichnen' })).toBeHidden();
  await expect(page.locator('#sk-facts')).toBeHidden();
  await page.getByRole('button', { name: 'Fenster, auf eine Wand ziehen' }).click();
  await expect(page.locator('#sketch')).toHaveClass(/full/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Vollbild', exact: true })).toBeVisible();
  await expect(page.locator('#sketch')).not.toHaveClass(/full/);
  await page.locator('#sk-undo').click();
  await expect(page.locator('#sk-what')).toContainText('Noch 7 von 7 Maßen offen.');

  // The laser: a reading goes to the chosen wall, then laserlog takes the next one.
  await page.locator('#laser-entry, #connect').filter({ visible: true }).first().click();
  await expect(page.locator('#status')).toHaveText('Verbunden mit UD 50C test');
  await page.getByRole('button', { name: /^Wand 1,/ }).click();
  await expect(page.locator('#sk-what')).toContainText('Wand 1');
  // The chosen measure stands out (dot where the laser goes, arrow to the end); the others step back.
  await expect(page.locator('#sk-svg .sk-focus')).toHaveCount(1);
  await expect(page.locator('#sk-svg .sk-tag--quiet').first()).toBeVisible();
  await page.evaluate((f) => (window as any).__laser.emit(f), FRAME_4998);
  await expect(page.getByRole('button', { name: /^Wand 1, 4,998 m, gemessen/ })).toBeVisible();
  await expect(page.locator('#sk-what')).toContainText('Wand 2');
  // By hand: the value goes to the next one.
  await page.getByLabel('Wert in m').fill('3,1');
  await page.getByLabel('Wert in m').press('Enter');
  await expect(page.getByRole('button', { name: /^Wand 2, 3,100 m, gemessen/ })).toBeVisible();
  await expect(page.locator('#sk-what')).toContainText('Wand 3');
  // The list shows nothing of it: the readings belong to the sketch.
  await expect(page.locator('#list-section')).toBeHidden();

  // A window by tapping: it lands on the longest wall without openings; remove it, and Undo brings it back.
  await page.getByRole('button', { name: 'Fenster, auf eine Wand ziehen' }).click();
  await expect(page.locator('#sk-what')).toContainText('Breite Fenster 1');
  await page.getByRole('button', { name: 'Fenster 1 entfernen' }).click();
  await expect(page.getByRole('button', { name: /^Breite Fenster 1,/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByRole('button', { name: /^Breite Fenster 1,/ })).toBeVisible();

  // A shaft noticed while measuring: tapped onto the chosen wall, measured right away; Undo takes it out again.
  await page.getByRole('button', { name: /^Wand 2,/ }).press('Enter');
  await page.getByRole('button', { name: 'Schacht, auf eine Wand ziehen' }).click();
  await expect(page.locator('#sk-toast')).toHaveText('Schacht 1 eingesetzt. Miss jetzt Breite und Tiefe.');
  await expect(page.locator('#sk-what')).toContainText('Schacht 1, Tiefe');
  await expect(page.getByRole('button', { name: /^Wand 2a,/ })).toBeVisible();
  await page.getByLabel('Wert in m').fill('0,5');
  await page.getByLabel('Wert in m').press('Enter');
  await expect(page.getByRole('button', { name: /^Schacht 1, Tiefe, 0,500 m, gemessen/ })).toBeVisible();
  await expect(page.locator('#sk-what')).toContainText('Schacht 1, Breite');
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByRole('button', { name: /^Schacht 1/ })).toHaveCount(0);

  // Kept over a reload, and the list is one tap away.
  await page.reload();
  await expect(page.getByRole('button', { name: /^Wand 1, 4,998 m, gemessen/ })).toBeVisible();
  await page.getByRole('button', { name: 'Liste', exact: true }).click();
  await expect(page.locator('#sketch')).toBeHidden();
  await expect(page.locator('#list-section')).toBeVisible();
});

test('checks a calculated wall against a measured one and shows the deviation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Skizze', exact: true }).click();
  await page.getByRole('button', { name: 'Beispiel zeichnen' }).click();
  // Chosen by keyboard: a label may lie outside the part of the drawing in view.
  const type = async (wall: string, value: string) => {
    await page.getByRole('button', { name: new RegExp(`^${wall},`) }).focus();
    await page.keyboard.press('Enter');
    await page.getByLabel('Wert in m').fill(value);
    await page.getByLabel('Wert in m').press('Enter');
  };
  // In an L the walls along one axis add up: with two of three measured, the third is calculated.
  await type('Wand 1', '7,05');
  await type('Wand 3', '2,7');
  const calculated = page.getByRole('button', { name: /^Wand 5, .*berechnet, zur Kontrolle messen$/ });
  await expect(calculated).toBeVisible();
  const expected = await tagValue(page, 'Wand 5');
  // Off by 6 mm: within the tolerance (1 cm + 1 mm per metre), so yellow with the deviation in cm.
  await type('Wand 5', String(expected + 0.006).replace('.', ','));
  await expect(page.locator('#sk-problem')).toHaveClass(/sk-problem--warn/);
  await expect(page.locator('#sk-problem')).toContainText('Wand 5 weicht um 0,6 cm ab');
  // Off by 20 cm: red.
  await type('Wand 5', String(expected + 0.2).replace('.', ','));
  await expect(page.locator('#sk-problem')).not.toHaveClass(/sk-problem--warn/);
  await expect(page.locator('#sk-problem')).toContainText('Wand 5: 20,0 cm Abweichung');
  await expect(page.getByRole('button', { name: /^Wand 5, .*passt nicht$/ })).toBeVisible();

  // With a wider tolerance in the workbench, 2,5 cm is yellow.
  await page.goto('/#workbench/settings');
  await page.getByLabel('Abweichung, die noch als Messungenauigkeit gilt').selectOption({ label: '3 cm' });
  await page.goto('/#measure/survey');
  await type('Wand 5', String(expected + 0.025).replace('.', ','));
  await expect(page.locator('#sk-problem')).toHaveClass(/sk-problem--warn/);
  await expect(page.locator('#sk-problem')).toContainText('Wand 5 weicht um 2,5 cm ab');
});

test('has no accessibility violations in the sketch', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Skizze', exact: true }).click();
  await page.getByRole('button', { name: 'Beispiel zeichnen' }).click();
  await page.getByRole('button', { name: /^Wand 2,/ }).click();
  await page.getByRole('button', { name: 'Komme nicht ran?' }).click();
  await expect(page.getByRole('button', { name: /In Teilen messen/ })).toBeVisible();
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('measures a window in detail and opens the room in openPlan3D', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Skizze', exact: true }).click();
  await page.getByRole('button', { name: 'Beispiel zeichnen' }).click();
  await page.getByRole('button', { name: 'Fenster, auf eine Wand ziehen' }).click();
  await page.getByRole('button', { name: 'Fenster 1 genauer messen' }).click();
  await expect(page.getByRole('heading', { name: 'Fenster 1 genauer' })).toBeVisible();
  await expect(page.locator('#sk-what')).toContainText('Fenster 1, Leibung, Breite');
  // The values go in one after the other; glass wider than the frame does not fit.
  const value = page.getByLabel('Wert in m');
  for (const v of ['1,135', '1,10', '1,20']) {
    await value.fill(v);
    await value.press('Enter');
  }
  await expect(page.locator('#sk-problem')).toContainText('Fenster 1: Ein inneres Maß ist nicht kleiner als das äußere');
  await expect(page.getByRole('button', { name: /^Glasfläche.*passt nicht/ })).toBeVisible();
  // A round arch: its rise follows from the width.
  await page.getByRole('button', { name: 'Rundbogen' }).click();
  await expect(page.getByRole('button', { name: 'Rundbogen' })).toHaveAttribute('aria-pressed', 'true');
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations).toEqual([]);
  await page.getByRole('button', { name: 'Zur Skizze' }).click();
  await expect(page.locator('#sk-detail')).toBeHidden();

  // openPlan3D: a link with the room in it, and the same as a file.
  const link = page.getByRole('link', { name: 'In openPlan3D öffnen' });
  await expect(link).toHaveAttribute('href', /^https:\/\/app\.openplan3d\.com\/#\/import\/v1\/[A-Za-z0-9_-]+$/);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Als openPlan3D-Datei sichern' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Raum-1-openplan3d.json');
  const plan = JSON.parse(await (await import('node:fs/promises')).readFile((await file.path())!, 'utf8'));
  expect(plan.openplanHandoffVersion).toBe(1);
  expect(plan.walls).toHaveLength(6);
  expect(plan.windows).toHaveLength(1);
  expect(plan.windows[0].sillHeight).toBe(0.9);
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

test('puts rooms together into a flat, door to door, each room its own survey', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Skizze', exact: true }).click();
  await page.getByRole('button', { name: 'Beispiel zeichnen' }).click();
  await page.getByRole('button', { name: 'Tür, auf eine Wand ziehen' }).click();
  // Alone in its project, a door leads nowhere yet: only outside or "don't know yet".
  await page.getByRole('button', { name: 'Wohin führt Tür 1?' }).click();
  await expect(page.locator('#sk-leads-box')).toContainText('Kein anderer Raum dieses Projekts hat schon eine Skizze.');
  await page.getByRole('button', { name: 'Wohin führt Tür 1?' }).click();

  // The next room: its own survey in the same project, its own sketch and door.
  await page.locator('#add-survey').evaluate((b: HTMLButtonElement) => b.click());
  await page.getByRole('button', { name: 'Raum anlegen' }).click();
  await expect(page.locator('#survey-title')).toHaveText('Raum 2');
  await page.getByRole('button', { name: 'Beispiel zeichnen' }).click();
  await page.getByRole('button', { name: 'Tür, auf eine Wand ziehen' }).click();
  await page.getByRole('button', { name: 'Wohin führt Tür 1?' }).click();
  await expect(page.locator('#sk-leads-box')).toContainText('Raum 1');
  await page.locator('#sk-leads-box').getByRole('button', { name: /^Tür 1 frei/ }).click();
  await expect(page.locator('#sk-toast')).toHaveText('Tür 1 führt zu Raum 1, Tür 1. Die Räume sind zusammengesetzt.');
  await expect(page.locator('#sk-facts')).toContainText('Verbunden:');
  await expect(page.locator('#sk-facts')).toContainText('in 2 Räumen');
  await expect(page.locator('#sk-problem')).toBeHidden();
  await expect(page.getByRole('link', { name: 'Raum 1 öffnen' })).toBeVisible();
  await expect(page.locator('#sk-svg .sk-lead')).toHaveText('→ Raum 1');
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations).toEqual([]);

  // openPlan3D gets the whole flat: both rooms, the shared door once.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Als openPlan3D-Datei sichern' }).click();
  const plan = JSON.parse(await (await import('node:fs/promises')).readFile((await (await download).path())!, 'utf8'));
  expect(plan.walls).toHaveLength(12);
  expect(plan.doors).toHaveLength(1);
  expect(plan.sections).toHaveLength(2);

  // The other room opens from the drawing, and its door knows where it leads; Undo lets both go.
  await page.getByRole('link', { name: 'Raum 1 öffnen' }).press('Enter');
  await expect(page.locator('#survey-title')).toHaveText('Raum 1');
  await expect(page.locator('#sk-svg .sk-lead')).toHaveText('→ Raum 2');
  await page.getByRole('link', { name: 'Raum 2 öffnen' }).press('Enter');
  await expect(page.locator('#survey-title')).toHaveText('Raum 2');
});

test('shows a project as an overview with its plan, its doors and export by format', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Skizze', exact: true }).click();
  await page.getByRole('button', { name: 'Beispiel zeichnen' }).click();
  await page.getByRole('button', { name: 'Tür, auf eine Wand ziehen' }).click();
  // A second room with a rough size only.
  await page.locator('#add-survey').evaluate((b: HTMLButtonElement) => b.click());
  const room = page.locator('dialog[open]');
  await room.getByLabel('Länge').fill('4');
  await room.getByLabel('Breite').fill('3');
  await room.getByRole('button', { name: 'Küche' }).click();
  await room.getByRole('button', { name: 'Raum anlegen' }).click();
  await expect(page.getByRole('heading', { name: 'Küche', level: 2 })).toBeVisible();

  // A tap on the project: its overview.
  if (isMobile) await page.getByRole('link', { name: 'Projekt 1' }).click();
  else await page.getByRole('link', { name: /^Projekt 1/ }).click();
  await expect(page.getByRole('heading', { name: 'Projekt 1', level: 2 })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Grundriss von Projekt 1' })).toBeVisible();
  await expect(page.locator('#pp-links')).toContainText('Tür 1 → noch offen');
  await expect(page.locator('#pp-links')).toContainText('Küchenoch nicht gezeichnet');
  await expect(page.locator('#pp-rooms')).toContainText('≈ 4,00 × 3,00 m');
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(axe.violations).toEqual([]);

  // Export asks for the format; a room alone too.
  await page.getByRole('button', { name: 'Projekt exportieren' }).click();
  const dialog = page.getByRole('dialog', { name: '„Projekt 1“ exportieren' });
  await expect(dialog.getByRole('link', { name: /In openPlan3D öffnen/ })).toHaveAttribute('href', /^https:\/\/app\.openplan3d\.com\//);
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: /Tabelle \(CSV\)/ }).click();
  expect((await download).suggestedFilename()).toBe('Projekt-1.csv');
  await expect(dialog).toContainText('„Projekt-1.csv“ gesichert.');
  await dialog.getByRole('button', { name: 'Schließen' }).click();
  await page.getByRole('button', { name: 'Exportieren Küche' }).click();
  const one = page.getByRole('dialog', { name: '„Küche“ exportieren' });
  await expect(one).toContainText('Zeichne zuerst einen Raum.');
  const json = page.waitForEvent('download');
  await one.getByRole('button', { name: /laserlog-Datei/ }).click();
  const file = JSON.parse(await (await import('node:fs/promises')).readFile((await (await json).path())!, 'utf8'));
  expect(file.data.surveys.map((x: { name: string }) => x.name)).toEqual(['Küche']);
  await one.getByRole('button', { name: 'Schließen' }).click();
  await page.getByRole('link', { name: 'Öffnen Küche' }).click();
  await expect(page.getByRole('heading', { name: 'Küche', level: 2 })).toBeVisible();

  // Side by side a second tap on the open project folds its rooms away.
  if (!isMobile) {
    await page.getByRole('link', { name: /^Projekt 1/ }).click();
    await expect(page.locator('#project-list').getByRole('link', { name: /^Küche/ })).toBeVisible();
    await page.getByRole('link', { name: /^Projekt 1/ }).click();
    await expect(page.locator('#project-list').getByRole('link', { name: /^Küche/ })).toBeHidden();
  }
});

/** A first visit: the tours (second hands-on test, #47) and the pages before connecting. */
test.describe('on a first visit', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('takes the start tour from its tile, then the room and the floor plan tour', async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    // Nothing opens by itself; the tour is the first tile, highlighted until it was taken.
    await page.waitForTimeout(600);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const tile = page.getByRole('link', { name: /Neu hier\? Kurzer Rundgang/ });
    await expect(tile).toHaveClass(/tile--main/);
    await tile.click();
    const first = page.getByRole('dialog', { name: isMobile ? 'Die Navigation' : 'Dein Laser' });
    await expect(first).toBeVisible();
    await expect(first).toContainText('🧭 Rundgang');
    await expect(page.getByRole('button', { name: 'Später' })).toBeHidden();
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations).toEqual([]);
    for (let i = 0; i < 8 && !(await page.getByRole('button', { name: 'Fertig' }).isVisible()); i++) {
      const count = await page.locator('.tour__count').textContent();
      await page.getByRole('button', { name: 'Weiter' }).click();
      await expect(page.locator('.tour__count')).not.toHaveText(count ?? '');
    }
    // The list is still empty: the last step shows how it will look.
    await expect(page.getByRole('dialog', { name: 'Alles an einem Ort' })).toContainText('So sieht das dann aus');
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(tile).not.toHaveClass(/tile--main/);

    // The first room: its tour comes by itself, once.
    await page.getByRole('button', { name: 'Erstes Projekt anlegen' }).click();
    await page.getByRole('button', { name: 'Anlegen', exact: true }).click();
    await page.getByRole('button', { name: 'Raum anlegen' }).click();
    const roomTour = page.getByRole('dialog', { name: 'Hier entsteht dein Raum' });
    await expect(roomTour).toBeVisible();
    await expect(roomTour).toContainText('Rundgang · Dein Raum');
    for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Weiter' }).click();
    await expect(page.getByRole('dialog', { name: 'Zum Schluss: erst mal ausprobieren?' })).toBeVisible();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // The first shape: what comes next, starting with "Fits" or "Draw again".
    await page.getByRole('button', { name: 'Beispiel zeichnen' }).click();
    const shapeTour = page.getByRole('dialog', { name: 'Erkannt: L-Form' });
    await expect(shapeTour).toBeVisible();
    await expect(shapeTour).toContainText('Rundgang · Dein Grundriss');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.reload();
    await page.waitForTimeout(600);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Again from below the sketch.
    await page.getByRole('button', { name: 'Skizze erklären' }).click();
    await expect(roomTour).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Again from the start page, without "Later"; Esc ends it.
    await page.goto('/#measure');
    await page.getByRole('link', { name: 'Rundgang', exact: true }).click();
    await expect(page.getByRole('dialog', { name: isMobile ? 'Die Navigation' : 'Dein Laser' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Später' })).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('says what the browser will ask before the first connection, in two short pages', async ({ page }) => {
    await page.addInitScript(installFakeLaser);
    await page.goto('/');
    await page.locator('#way-connect').click();
    const one = page.getByRole('dialog', { name: 'Gleich fragt dein Browser' });
    await expect(one).toBeVisible();
    await expect(one).toContainText('Schritt 1 von 2');
    await expect(one.getByRole('heading', { name: 'Gleich fragt dein Browser' })).toBeFocused();
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(axe.violations).toEqual([]);
    await one.getByRole('button', { name: 'Weiter' }).click();
    const two = page.getByRole('dialog', { name: 'Deinen Laser wählen' });
    await expect(two).toContainText('Unbekanntes Gerät');
    await two.getByRole('button', { name: 'Zurück' }).click();
    await expect(one).toBeVisible();
    await one.getByRole('button', { name: 'Weiter' }).click();
    await two.getByRole('button', { name: 'Verbinden' }).click();
    await expect(page.getByRole('link', { name: /Laser verbunden: UD 50C test/ })).toBeVisible();
    // Once is enough.
    expect(await page.evaluate(() => localStorage.getItem('laserlog.connectExplained'))).toBe('seen');
  });
});

test('takes a floor from DomusVox: one room per room, undo, and again', async ({ page }) => {
  const { tripLink, FROM_DOMUSVOX } = await import('../src/sketch/domusvox');
  const block = (x: number, y: number, dx: number, dy: number, size: number[], extra = {}) => ({
    identifier: `b${x}${y}`,
    dimensions: size,
    transform: [dx, 0, dy, 0, 0, 1, 0, 0, -dy, 0, dx, 0, x, size[1]! / 2, y, 1],
    story: 0,
    category: {},
    ...extra,
  });
  const trip = {
    domusvoxRoundTrip: 1,
    home: { id: 'h-test', name: 'Musterhaus' },
    floor: { level: 0, name: 'Erdgeschoss' },
    returnTo: 'http://nas.local:8080/plan-editor.html',
    rooms: [
      { id: 'kitchen', section: 0, outline: [[0, 0], [4.12, 0], [4.12, 3.12], [0, 3.12]] },
      { id: 'bath', section: 1, outline: [[4.12, 0], [6.74, 0], [6.74, 3.12], [4.12, 3.12]] },
    ],
    plan: {
      walls: [block(3.37, 0, 1, 0, [6.74, 2.6, 0.12]), block(6.74, 1.56, 0, 1, [3.12, 2.6, 0.12]), block(3.37, 3.12, -1, 0, [6.74, 2.6, 0.12]), block(0, 1.56, 0, -1, [3.12, 2.6, 0.12]), block(4.12, 1.56, 0, 1, [3.12, 2.6, 0.12])],
      doors: [block(4.12, 1.5, 0, 1, [0.885, 2.01, 0.12])],
      windows: [block(2, 0, 1, 0, [1.2, 1.3, 0.12], { sillHeight: 0.85 })],
      sections: [{ displayName: 'Küche' }, { displayName: 'Bad' }],
    },
  };
  const link = (await tripLink(trip, '/', FROM_DOMUSVOX))!;
  await page.goto('/#measure');
  await page.goto(link);
  const banner = page.locator('#domusvox');
  await expect(banner).toContainText('Etage „Erdgeschoss“ aus DomusVox: 2 Räume, bereit zum Messen.');
  expect(new URL(page.url()).hash).not.toContain('domusvox');
  const saved = () =>
    page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('laserlog.v1') ?? '{}');
      return { projects: s.projects.map((p: { name: string }) => p.name), surveys: s.surveys.map((x: { name: string; domusvoxRoom?: string }) => [x.name, x.domusvoxRoom]) };
    });
  await expect.poll(saved).toMatchObject({ projects: expect.arrayContaining(['Musterhaus · Erdgeschoss']), surveys: expect.arrayContaining([['Küche', 'kitchen'], ['Bad', 'bath']]) });
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);

  // Back to DomusVox from a room's sketch (#52): the whole floor after the # of DomusVox's address.
  await page.getByRole('link', { name: 'Küche' }).first().click();
  const back = page.getByRole('link', { name: 'Zurück an DomusVox auf nas.local:8080' });
  await expect(back).toHaveAttribute('href', /^http:\/\/nas\.local:8080\/plan-editor\.html#\/laserlog\/v1\//);
  const href = (await back.getAttribute('href'))!;
  const sent = await page.evaluate(async (text) => {
    const payload = text.split('#/laserlog/v1/')[1] ?? '';
    const plain = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const stream = new Blob([Uint8Array.from(plain, (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return JSON.parse(await new Response(stream).text()) as { rooms: { id: string }[]; home: { id: string } };
  }, href);
  expect(sent.home.id).toBe('h-test');
  expect(sent.rooms.map((r) => r.id)).toEqual(['kitchen', 'bath']);

  // The same floor again: it opens what is there and offers to take it again.
  await page.goto(link);
  await expect(banner).toContainText('hast du schon');
  await banner.getByRole('button', { name: 'Neu übernehmen' }).click();
  await expect(banner).toContainText('2 Räume');
  await banner.getByRole('button', { name: 'Rückgängig' }).click();
  expect((await saved()).projects.filter((n: string) => n === 'Musterhaus · Erdgeschoss')).toHaveLength(1);
});
