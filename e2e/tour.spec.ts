// A first visit: the tours and the pages before the first connection.

import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { installFakeLaser } from './fake-bluetooth';

test.use({ locale: 'de-DE' });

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
