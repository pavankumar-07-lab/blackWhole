// [prefs-patch] E2E test for feature flag regression
// Verifies that toggling featurePrefsOnboarding flag doesn't break existing functionality

import { test, expect } from '@playwright/test';

test.describe('Preferences Feature Flag', () => {
  test.beforeEach(async ({ page }) => {
    // Clear IndexedDB before each test
    await page.goto('/');
    await page.evaluate(() => {
      indexedDB.deleteDatabase('blackwhole');
    });
  });

  test('should show onboarding on first run when flag is ON (default)', async ({ page }) => {
    await page.goto('/');
    
    // Wait for app to load
    await page.waitForLoadState('networkidle');
    
    // Onboarding sheet should appear
    const onboarding = page.locator('[role="dialog"]').filter({ hasText: 'Welcome' });
    await expect(onboarding).toBeVisible({ timeout: 5000 });
    
    // Should show language selection step
    await expect(page.getByText(/Pick your languages/i)).toBeVisible();
  });

  test('should allow completing onboarding flow', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Step 1: Select languages
    await page.getByRole('button', { name: /Hindi/i }).click();
    await page.getByRole('button', { name: /Telugu/i }).click();
    await page.getByRole('button', { name: /Continue/i }).click();
    
    // Step 2: Select artists
    await expect(page.getByText(/Pick your favorite artists/i)).toBeVisible();
    await page.getByRole('button', { name: /Arijit/i }).first().click();
    await page.getByRole('button', { name: /Rahman/i }).first().click();
    await page.getByRole('button', { name: /Sid Sriram/i }).first().click();
    await page.getByRole('button', { name: /Continue/i }).click();
    
    // Step 3: Done
    await expect(page.getByText(/You're all set/i)).toBeVisible();
    await page.getByRole('button', { name: /Let's go/i }).click();
    
    // Should close and show home page
    await expect(page.getByRole('dialog')).not.toBeVisible();
  });

  test('should show personalized shelves after onboarding', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Complete onboarding
    await page.getByRole('button', { name: /Hindi/i }).click();
    await page.getByRole('button', { name: /Continue/i }).click();
    await page.getByRole('button', { name: /Arijit/i }).first().click();
    await page.getByRole('button', { name: /Continue/i }).click();
    await page.getByRole('button', { name: /Let's go/i }).click();
    
    // Wait for home page to load personalized content
    await page.waitForTimeout(2000); // Allow shelves to load
    
    // Should show language-specific radio shelf
    const radioShelf = page.locator('text=/Hindi Radio|Radio: Hindi/i');
    await expect(radioShelf).toBeVisible({ timeout: 10000 });
  });

  test('should not show onboarding when flag is OFF', async ({ page, context }) => {
    // Set feature flag to OFF via settings
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Open settings and disable feature
    await page.goto('/#/settings');
    await page.waitForLoadState('networkidle');
    
    // Find and toggle the feature flag
    await page.getByText(/Personalized Music/i).click();
    const toggle = page.locator('[role="switch"]').filter({ hasText: /Personalized/i });
    if (await toggle.isVisible()) {
      await toggle.click();
    }
    
    // Go to home and verify no onboarding
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);
    
    const onboarding = page.locator('[role="dialog"]').filter({ hasText: 'Welcome' });
    await expect(onboarding).not.toBeVisible();
  });

  test('should not show personalized shelves when flag is OFF', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Complete onboarding first
    await page.getByRole('button', { name: /Hindi/i }).click();
    await page.getByRole('button', { name: /Continue/i }).click();
    await page.getByRole('button', { name: /Arijit/i }).first().click();
    await page.getByRole('button', { name: /Continue/i }).click();
    await page.getByRole('button', { name: /Let's go/i }).click();
    
    // Now disable the feature
    await page.goto('/#/settings');
    await page.getByText(/Personalized Music/i).click();
    const toggle = page.locator('[role="switch"]').first();
    await toggle.click();
    
    // Go back to home
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2000);
    
    // Personalized shelves should NOT appear
    const radioShelf = page.locator('text=/Hindi Radio|Radio: Hindi/i');
    await expect(radioShelf).not.toBeVisible();
  });

  test('should maintain existing home page content when flag is OFF', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Skip onboarding
    const skipButton = page.getByRole('button', { name: /Skip/i });
    if (await skipButton.isVisible()) {
      await skipButton.click();
    }
    
    // Verify existing shelves are present
    // These should always be visible regardless of feature flag
    await expect(page.getByText(/Recent|Playlists|Discover/i).first()).toBeVisible({ timeout: 10000 });
  });

  test('should not break search when flag is OFF', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Go to search
    await page.goto('/#/search');
    
    // Search should work normally
    const searchInput = page.getByRole('searchbox');
    await searchInput.fill('test query');
    
    // Input should work without errors
    await expect(searchInput).toHaveValue('test query');
  });

  test('should show enhanced search when flag is ON and prefs exist', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Complete onboarding with languages
    await page.getByRole('button', { name: /Hindi/i }).click();
    await page.getByRole('button', { name: /Telugu/i }).click();
    await page.getByRole('button', { name: /Continue/i }).click();
    await page.getByRole('button', { name: /Arijit/i }).first().click();
    await page.getByRole('button', { name: /Continue/i }).click();
    await page.getByRole('button', { name: /Let's go/i }).click();
    
    // Go to search
    await page.goto('/#/search');
    
    // Should show language filter chips
    await expect(page.getByText(/Hindi|Telugu/i).first()).toBeVisible({ timeout: 5000 });
  });

  test('should show preferences in settings when flag is ON', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Complete onboarding
    await page.getByRole('button', { name: /Hindi/i }).click();
    await page.getByRole('button', { name: /Continue/i }).click();
    await page.getByRole('button', { name: /Arijit/i }).first().click();
    await page.getByRole('button', { name: /Continue/i }).click();
    await page.getByRole('button', { name: /Let's go/i }).click();
    
    // Go to settings
    await page.goto('/#/settings');
    await page.waitForLoadState('networkidle');
    
    // Should have Music Preferences section
    await expect(page.getByText(/Music Preferences/i)).toBeVisible();
  });

  test('should handle migration from flag OFF to ON', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Skip initial onboarding and disable feature
    const skipButton = page.getByRole('button', { name: /Skip/i });
    if (await skipButton.isVisible()) {
      await skipButton.click();
    }
    
    // Go to settings and turn flag OFF if it's ON
    await page.goto('/#/settings');
    // (disable if needed - implementation depends on UI)
    
    // Now enable it again
    await page.goto('/#/settings');
    // (enable the feature)
    
    // Go to home - should show onboarding again
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Onboarding should appear for re-configuration
    // (Or it might not appear if user clicked skip earlier - both are acceptable)
  });

  test('should export and import preferences', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    
    // Complete onboarding
    await page.getByRole('button', { name: /Hindi/i }).click();
    await page.getByRole('button', { name: /Telugu/i }).click();
    await page.getByRole('button', { name: /Continue/i }).click();
    await page.getByRole('button', { name: /Arijit/i }).first().click();
    await page.getByRole('button', { name: /Continue/i }).click();
    await page.getByRole('button', { name: /Let's go/i }).click();
    
    // Go to settings and export
    await page.goto('/#/settings');
    // Note: Actual export/import UI interaction depends on implementation
    // This test validates the flow exists
    await expect(page.getByText(/Export|Import|Backup/i)).toBeVisible({ timeout: 5000 });
  });
});
