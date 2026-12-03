// Number fields on phones: the iPhone number pad has no Enter key, so the button next to the
// field goes on to the next value and keeps the keyboard up (the field keeps the focus).

import { expect, test, type Locator } from '@playwright/test';

test.use({ locale: 'de-DE' });

const press = (button: Locator) => (test.info().project.name === 'phone' ? button.tap() : button.click());

test('"Übernehmen" in the sketch keeps the keyboard up for the next measure', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#measure/survey');
  await page.getByRole('button', { name: 'Skizze', exact: true }).click();
  await page.getByRole('button', { name: 'Beispiel zeichnen' }).click();
  await page.getByRole('button', { name: 'Passt', exact: true }).click();
  const value = page.getByLabel('Wert in m');
  await value.fill('3,1');
  await press(page.getByRole('button', { name: 'Übernehmen' }));
  await expect(page.getByRole('button', { name: /^Wand 1, 3,100 m, gemessen/ })).toBeVisible();
  await expect(page.locator('#sk-what')).toContainText('Wand 2');
  await expect(value).toBeFocused();
  await expect(value).toHaveValue('');
  // A wrong value stays in the field, with the keyboard still up.
  await value.fill('x');
  await press(page.getByRole('button', { name: 'Übernehmen' }));
  await expect(value).toBeFocused();
  await expect(value).toHaveAttribute('aria-invalid', 'true');
});

test('"Hinzufügen" keeps the keyboard up for the next typed value', async ({ page }) => {
  await page.goto('/#measure/survey');
  const value = page.getByLabel('Länge', { exact: true });
  await value.fill('2,5');
  await press(page.getByRole('button', { name: 'Hinzufügen' }));
  await expect(page.locator('#live')).toHaveText('2,500 m');
  await expect(value).toBeFocused();
});

test('on touch screens "Weiter" goes from length to width to the name', async ({ page }) => {
  test.skip(test.info().project.name !== 'phone', 'only touch screens show "Weiter"');
  await page.goto('/');
  await page.getByRole('button', { name: 'Erstes Projekt anlegen' }).click();
  await page.getByRole('dialog', { name: 'Neues Projekt' }).getByRole('button', { name: 'Anlegen' }).click();
  const room = page.getByRole('dialog', { name: 'Der erste Raum' });
  const next = room.getByRole('button', { name: 'Weiter' });
  await expect(room.getByLabel('Länge')).toBeFocused();
  await room.getByLabel('Länge').fill('5,5');
  await press(next);
  await expect(room.getByLabel('Breite')).toBeFocused();
  await room.getByLabel('Breite').fill('4');
  await press(next);
  await expect(page.getByLabel('Welcher Raum ist es?')).toBeFocused();
  await expect(next).toBeHidden();
});
