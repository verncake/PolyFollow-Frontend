import { test, expect } from '@playwright/test';

const TEST_ADDRESS = '0x492442eab586f242b53bda933fd5de859c8a3782';

test.describe('Profile Page', () => {
  test('should load profile page with PnL data', async ({ page }) => {
    await page.goto(`/profile/${TEST_ADDRESS}`);

    // Wait for page to load - title contains "Polymarket"
    await expect(page).toHaveTitle(/Polymarket/i);

    // Check Quick Stats section exists - use the actual labels from the UI
    await expect(page.getByText('Portfolio Value')).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('USDC.e Balance')).toBeVisible();
    await expect(page.getByText('Markets Traded')).toBeVisible();
  });

  test('should display PnL chart with time period selector', async ({ page }) => {
    await page.goto(`/profile/${TEST_ADDRESS}`);

    // Wait for chart section to load - look for P/L Over Time heading
    await expect(page.getByText('P/L Over Time')).toBeVisible({ timeout: 30000 });

    // Check all time period buttons exist
    await expect(page.getByRole('button', { name: '1D' })).toBeVisible();
    await expect(page.getByRole('button', { name: '1W' })).toBeVisible();
    await expect(page.getByRole('button', { name: '1M' })).toBeVisible();
    await expect(page.getByRole('button', { name: '6M' })).toBeVisible();
    await expect(page.getByRole('button', { name: '1Y' })).toBeVisible();
  });

  test('should switch PnL time period', async ({ page }) => {
    await page.goto(`/profile/${TEST_ADDRESS}`);

    // Wait for chart to load
    await expect(page.getByText('P/L Over Time')).toBeVisible({ timeout: 30000 });

    // Click 1W period
    await page.getByRole('button', { name: '1W' }).click();

    // Verify the button is visible after click
    await expect(page.getByRole('button', { name: '1W' })).toBeVisible();
  });

  test('should display active positions tab', async ({ page }) => {
    await page.goto(`/profile/${TEST_ADDRESS}`);

    // Wait for the Active tab to be visible
    await expect(page.getByRole('tab', { name: /Active/i })).toBeVisible({ timeout: 30000 });
  });

  test('should display closed positions tab', async ({ page }) => {
    await page.goto(`/profile/${TEST_ADDRESS}`);

    // Wait for the Closed tab to be visible
    await expect(page.getByRole('tab', { name: /Closed/i })).toBeVisible({ timeout: 30000 });
  });
});

test.describe('Leaderboard Page', () => {
  test('should load leaderboard', async ({ page }) => {
    await page.goto('/leaderboard');

    // Wait for leaderboard to load - title from layout or h1
    await expect(page).toHaveTitle(/Polymarket/i);
    await expect(page.getByText('Leaderboard')).toBeVisible({ timeout: 30000 });
  });

  test('should display trader count stats', async ({ page }) => {
    await page.goto('/leaderboard');

    // Wait for stats to load
    await expect(page.getByText('Total Traders')).toBeVisible({ timeout: 30000 });
    await expect(page.getByText('Average Score')).toBeVisible();
  });
});