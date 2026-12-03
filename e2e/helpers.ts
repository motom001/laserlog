// What the browser tests share: frames of a real laser and small steps.

import { expect, type Page } from '@playwright/test';

// AutoSync frame from a real Universal Distance 50C: 1.8871 m.
export const FRAME_1887 = [0xc0, 0x55, 0x10, 0x06, 0x00, 0x49, 0x00, 0x21, 0x8e, 0xf1, 0x3f, 0, 0, 0, 0, 0, 0, 0, 0, 0x34];
export const FRAME_4998 = [0xc0, 0x55, 0x10, 0x06, 0x00, 0x4b, 0x00, 0x28, 0xed, 0x9f, 0x40, 0, 0, 0, 0, 0, 0, 0, 0, 0xd4];

/** Display: the settings in the Workbench (decision L17: only help at the top right). */
export async function openDisplay(page: Page) {
  await page.locator('#area-workbench').click();
  await page.getByRole('link', { name: 'Einstellungen', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Einstellungen', level: 2 })).toBeVisible();
}

export function isMobileLayout(page: Page) {
  return (page.viewportSize()?.width ?? 1280) <= 820;
}

/** A value in the room sketch, read from its label (e.g. "Wand 1, 4,21 m"). */
export const tagValue = async (page: Page, name: string) => {
  const label = (await page.getByRole('button', { name: new RegExp(`^${name},`) }).getAttribute('aria-label')) ?? '';
  return Number(label.split(', ')[1]!.replace(' m', '').replace(',', '.'));
};
