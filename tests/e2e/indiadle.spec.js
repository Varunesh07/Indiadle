import { test, expect } from '@playwright/test';

test.describe('Indiadle core flows', () => {
  test('loads Statele map, makes a guess, verifies no distance clues, and switches modes', async ({
    page,
  }) => {
    await page.goto('/');

    // Wordmark & mode tabs visible
    await expect(page.getByRole('button', { name: 'Indiadle home' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Statele' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Districtle' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Cityle' })).toBeVisible();

    // Map SVG loads with 36 state/UT polygons
    const svg = page.getByTestId('india-map-svg');
    await expect(svg).toBeVisible();
    await expect(svg.locator('path[data-region-state]')).toHaveCount(36);

    // Search by alias and submit a guess
    const input = page.getByRole('combobox');
    await input.fill('Orissa');
    await input.press('Enter');

    await expect(page.getByText('Odisha')).toBeVisible();
    await expect(page.getByText('1 guess')).toBeVisible();
    // Ensure no distance units appear in the game UI
    const mainText = await page.locator('main').innerText();
    expect(mainText).not.toMatch(/\b\d+\s*km\b/i);

    // Switch to Districtle and verify disambiguation
    await page.getByRole('tab', { name: 'Districtle' }).click();
    await expect(svg.locator('path[data-region-state]')).toHaveCount(734);
    await input.fill('Bilaspur');
    await expect(page.getByRole('option', { name: /Chhattisgarh/ })).toBeVisible();
    await expect(page.getByRole('option', { name: /Himachal Pradesh/ })).toBeVisible();

    // Switch to Cityle and verify it reuses the 734 district polygons
    await page.getByRole('tab', { name: 'Cityle' }).click();
    await expect(svg.locator('path[data-region-state]')).toHaveCount(734);
    await input.fill('Bombay');
    await expect(page.getByRole('option', { name: /Mumbai/ }).first()).toContainText('Mumbai');
  });

  test('opens settings, toggles dark theme, and visits Data Attribution view', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Open settings' }).click();
    await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('button', { name: 'View', exact: true }).click();
    await expect(page.getByText('Data Attribution & Methodology')).toBeVisible();
    await expect(page.getByText('GeoNames Cities Gazetteer')).toBeVisible();

    await page.getByRole('button', { name: 'Back to game' }).click();
    await expect(page.getByTestId('india-map-svg')).toBeVisible();
  });

  test('has no horizontal overflow and handles give up confirmation cleanly', async ({ page }) => {
    await page.goto('/');
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasOverflow).toBe(false);

    await page.getByRole('button', { name: 'Give up' }).click();
    await expect(page.getByText('Give up this puzzle?')).toBeVisible();
    await page.getByRole('button', { name: 'Reveal answer' }).click();
    await expect(page.getByText('The answer was')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Share result' })).toBeVisible();
  });
});
