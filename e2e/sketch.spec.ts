// The room sketch: measuring wall by wall, checks, windows in detail, the flat, a floor from DomusVox.

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { installFakeLaser } from './fake-bluetooth';
import { FRAME_4998, tagValue } from './helpers';

test.use({ locale: 'de-DE' });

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
  // The view stays where it is, as for a door or a window.
  await page.getByRole('button', { name: /^Wand 2,/ }).press('Enter');
  // Where Wand 1 sits in the drawing, after the frames have settled (the page itself may scroll).
  const wall1 = () =>
    page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              const label = [...document.querySelectorAll('#sketch [role="button"]')].find((e) =>
                e.getAttribute('aria-label')?.startsWith('Wand 1,'),
              )!;
              const a = label.getBoundingClientRect();
              const b = document.querySelector('#sk-svg')!.getBoundingClientRect();
              done([a.x - b.x, a.y - b.y, a.width]);
            }),
          ),
        ),
    );
  const before = await wall1();
  await page.getByRole('button', { name: 'Schacht, auf eine Wand ziehen' }).click();
  await expect(page.locator('#sk-toast')).toHaveText('Schacht 1 eingesetzt. Miss jetzt Breite und Tiefe.');
  expect(await wall1()).toEqual(before);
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
