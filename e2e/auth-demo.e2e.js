import { expect, test } from '@playwright/test';

test('simulated authorization demo signs in and resets', async ({ page }) => {
  await page.goto('/auth-demo.html');
  const viewer = page.locator('#viewer');
  await expect(viewer.getByLabel('Resource access')).toContainText('Demonstration access');
  const popupPromise = page.waitForEvent('popup');
  await viewer.getByRole('button', { name: 'Sign in' }).click();
  const popup = await popupPromise;
  await popup.getByRole('button', { name: 'Approve demonstration access' }).click();
  await expect(viewer.getByLabel('Resource access')).toBeHidden();
  await expect(viewer.locator('[data-el="manifest-title"]')).not.toBeEmpty();
  await page.getByRole('button', { name: 'Reset demo' }).click();
  await expect(viewer.getByLabel('Resource access')).toContainText('Demonstration access');
});
