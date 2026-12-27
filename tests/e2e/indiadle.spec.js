import { test, expect } from '@playwright/test';

test.describe('Indiadle core flows', () => {
  test('defaults to dark theme, persists light/system choices, and opens Attribution view', async ({
    page,
  }) => {
    await page.goto('/');
    // Dark mode is default on first visit
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('button', { name: 'Open settings' }).click();
    await page.getByRole('button', { name: 'Light' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Persists light theme across full page reload
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // System option is present and selectable
    await page.getByRole('button', { name: 'Open settings' }).click();
    await expect(page.getByRole('button', { name: 'System' })).toBeVisible();
    await page.getByRole('button', { name: 'Dark' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('button', { name: 'View', exact: true }).click();
    await expect(page.getByText('Data Attribution & Methodology')).toBeVisible();
    await expect(page.getByText('GeoNames Cities Gazetteer')).toBeVisible();

    await page.getByRole('button', { name: 'Back to game' }).click();
    await expect(page.getByTestId('india-map-svg')).toBeVisible();
  });

  test('auto-zooms on valid guesses, ignores browsing/duplicates, supports reset and history click', async ({
    page,
  }) => {
    await page.goto('/');

    const svg = page.getByTestId('india-map-svg');
    await expect(svg).toBeVisible();
    await expect(svg.locator('path[data-region-state]')).toHaveCount(36);
    await expect(page.getByTestId('attempt-counter')).toHaveText('Guesses: 0/7');
    await expect(page.getByTestId('gameplay-timer')).toHaveText('Time: 00:00');
    await expect(svg).toHaveAttribute('data-zoom-k', '1.00');

    // Typing / browsing autocomplete must NOT zoom
    const input = page.getByRole('combobox');
    await input.fill('Rajasthan');
    await page.waitForTimeout(250);
    await expect(svg).toHaveAttribute('data-zoom-k', '1.00');

    // Submitting a valid guess auto-zooms and starts timer
    await input.press('Enter');
    await expect(page.getByTestId('attempt-counter')).toHaveText('Guesses: 1/7');
    await page.waitForTimeout(800);
    const rajZoom = Number(await svg.getAttribute('data-zoom-k'));
    expect(rajZoom).toBeGreaterThan(1.3);
    expect(rajZoom).toBeLessThanOrEqual(4.2);

    // Ensure no distance units appear in gameplay UI
    const mainText = await page.locator('main').innerText();
    expect(mainText).not.toMatch(/\b\d+\s*km\b/i);

    // Timer ticks after first guess
    await page.waitForTimeout(1300);
    expect(await page.getByTestId('gameplay-timer').innerText()).not.toBe('Time: 00:00');

    // Reset view returns immediately to national view
    await page.getByRole('button', { name: 'Reset map view' }).click();
    await expect(svg).toHaveAttribute('data-zoom-k', '1.00');

    // Clicking previous guess history entry smoothly focuses back without adding an attempt
    await page.getByRole('button', { name: /Rajasthan/i }).click();
    await page.waitForTimeout(800);
    expect(Number(await svg.getAttribute('data-zoom-k'))).toBeGreaterThan(1.3);
    await expect(page.getByTestId('attempt-counter')).toHaveText('Guesses: 1/7');

    // Distant consecutive guess (Assam) smoothly moves viewport x position
    const rajX = Number(await svg.getAttribute('data-zoom-x'));
    await input.fill('Assam');
    await input.press('Enter');
    await page.waitForTimeout(800);
    const assamX = Number(await svg.getAttribute('data-zoom-x'));
    expect(Math.abs(assamX - rajX)).toBeGreaterThan(100);

    // Switch to Districtle: unlimited counter, 734 districts, auto-focus on guess
    await page.getByRole('tab', { name: 'Districtle' }).click();
    await expect(svg.locator('path[data-region-state]')).toHaveCount(734);
    await expect(page.getByTestId('attempt-counter')).toHaveText('Guesses: 0');
    await expect(page.getByTestId('gameplay-timer')).toHaveText('Time: 00:00');
    await input.fill('Bilaspur');
    await expect(page.getByRole('option', { name: /Chhattisgarh/ })).toBeVisible();
    await expect(page.getByRole('option', { name: /Himachal Pradesh/ })).toBeVisible();
    await input.press('Enter');
    await page.waitForTimeout(800);
    expect(Number(await svg.getAttribute('data-zoom-k'))).toBeGreaterThanOrEqual(2.4);

    // Switch to Cityle: unlimited counter, reuses 734 districts, auto-focuses district
    await page.getByRole('tab', { name: 'Cityle' }).click();
    await expect(svg.locator('path[data-region-state]')).toHaveCount(734);
    await expect(page.getByTestId('attempt-counter')).toHaveText('Guesses: 0');
    await input.fill('Bombay');
    await expect(page.getByRole('option', { name: /Mumbai/ }).first()).toContainText('Mumbai');
  });

  test('respects reduced motion, avoids overflow, and completes give-up reveal animation', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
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
    // Revealed region uses distinct 'revealed' state rather than solved green
    await expect(page.locator('path[data-region-state="revealed"]')).toHaveCount(1);
    // Zoomed straight to revealed state without transition delay under reduced motion
    expect(Number(await page.getByTestId('india-map-svg').getAttribute('data-zoom-k'))).toBeGreaterThan(
      1.3
    );
  });
});
