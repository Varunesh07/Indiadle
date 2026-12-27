import { test, expect } from '@playwright/test';

test.describe('Indiadle connected challenges & Tamilnadle', () => {
  test('locks Districtle & Cityle until Statele finishes, keeps Tamilnadle independent, and unlocks persistently', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByTestId('daily-progress')).toContainText('0/4 completed');

    // All 4 mode tabs visible without horizontal overflow
    for (const tab of ['Statele', 'Districtle', 'Cityle', 'Tamilnadle']) {
      await expect(page.getByRole('tab', { name: tab })).toBeVisible();
    }
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1
    );
    expect(hasOverflow).toBe(false);

    // Districtle and Cityle must be locked initially with zero spoilers
    await page.getByRole('tab', { name: 'Districtle' }).click();
    await expect(page.getByTestId('locked-challenge-card')).toBeVisible();
    await expect(
      page.getByText('Complete today’s Statele to unlock this challenge.')
    ).toBeVisible();

    await page.getByRole('tab', { name: 'Cityle' }).click();
    await expect(page.getByTestId('locked-challenge-card')).toBeVisible();

    // Tamilnadle is independent and immediately playable with 38 districts and 0/7 limit
    await page.getByRole('tab', { name: 'Tamilnadle' }).click();
    const svg = page.getByTestId('india-map-svg');
    await expect(svg).toBeVisible();
    await expect(svg.locator('path[data-region-state]')).toHaveCount(38);
    await expect(page.getByTestId('attempt-counter')).toHaveText('Guesses: 0/7');
    await expect(page.getByTestId('gameplay-timer')).toHaveText('Time: 00:00');
    await page.getByRole('combobox').fill('Mayiladuthurai');
    await expect(page.getByRole('option', { name: /Mayiladuthurai/ })).toBeVisible();

    // Give up Statele -> unlocks Districtle and Cityle and persists across reload
    await page.getByRole('tab', { name: 'Statele' }).click();
    await page.getByRole('button', { name: 'Give up' }).click();
    await page.getByRole('button', { name: 'Reveal answer' }).click();
    await expect(page.getByRole('button', { name: 'Districtle' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Close dialog' }).click();

    await page.reload();
    await expect(page.getByTestId('daily-progress')).toContainText('1/4 completed');

    await page.getByRole('tab', { name: 'Districtle' }).click();
    await expect(page.getByTestId('locked-challenge-card')).toHaveCount(0);
    await expect(page.getByTestId('mode-context-label')).toContainText('Districtle —');
    await expect(page.getByTestId('india-map-svg')).toBeVisible();
    await expect(page.getByTestId('attempt-counter')).toHaveText('Guesses: 0/7');
  });

  test('allows state-scoped Unlimited Practice for Districtle & Cityle without unlocking daily', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('tab', { name: 'Districtle' }).click();
    await expect(page.getByTestId('locked-challenge-card')).toBeVisible();

    // Switch to Unlimited -> unlocks immediately with searchable state selector
    await page.getByRole('button', { name: 'Unlimited' }).click();
    await expect(page.getByTestId('practice-state-selector')).toBeVisible();
    await expect(page.getByTestId('india-map-svg')).toBeVisible();

    // Pick Tamil Nadu -> renders all 38 districts
    await page.getByTestId('practice-state-selector').getByRole('button').click();
    await page.getByRole('textbox', { name: 'Filter practice state' }).fill('Tamil Nadu');
    await page.getByRole('option', { name: /Tamil Nadu/ }).click();
    await expect(page.getByTestId('mode-context-label')).toHaveText('Districtle — Tamil Nadu');
    await expect(page.getByTestId('india-map-svg').locator('path[data-region-state]')).toHaveCount(
      38
    );

    // Switch back to Daily -> still locked because Statele is unfinished
    await page.getByRole('button', { name: 'Daily', exact: true }).click();
    await expect(page.getByTestId('locked-challenge-card')).toBeVisible();
  });

  test('preserves dark theme default, light/system settings, attribution page, and reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.getByRole('button', { name: 'Open settings' }).click();
    await page.getByRole('button', { name: 'Light' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    await page.getByRole('button', { name: 'Open settings' }).click();
    await expect(page.getByRole('button', { name: 'System' })).toBeVisible();
    await page.getByRole('button', { name: 'View', exact: true }).click();
    await expect(page.getByText('Data Attribution & Methodology')).toBeVisible();
    await expect(page.getByText('Tamil Nadu 38-District Boundaries')).toBeVisible();
  });
});
