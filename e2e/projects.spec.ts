// Projects and rooms: create, delete with undo, the columns and the tree, the project overview.

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.use({ locale: 'de-DE' });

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
