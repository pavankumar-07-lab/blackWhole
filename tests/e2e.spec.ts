import { expect, test } from '@playwright/test';

const BLOCKED_DOMAINS = [
  'youtube.com',
  'youtu.be',
  'spotify.com',
  'deezer.com',
  'tidal.com',
  'qobuz.com',
  'music.apple.com',
];

test('Blackwhole PWA smoke test: navigation, library playlist, monochrome theme, and clean network', async ({
  page,
}) => {
  const requestedUrls: string[] = [];
  page.on('request', (req) => requestedUrls.push(req.url().toLowerCase()));

  await page.addInitScript(() => {
    sessionStorage.setItem('bw_intro_shown', '1');
  });

  await page.goto('/');
  await expect(page).toHaveTitle(/Blackwhole/i);

  // Dismiss first-run onboarding if present
  const skipBtn = page.getByRole('button', { name: /Skip for now/i });
  await skipBtn.waitFor({ state: 'visible', timeout: 4000 }).then(() => skipBtn.click()).catch(() => {});

  // Verify monochrome OLED tokens on body
  const colors = await page.evaluate(() => {
    const cs = getComputedStyle(document.body);
    return { bg: cs.backgroundColor, fg: cs.color };
  });
  expect(colors.bg).toBe('rgb(0, 0, 0)');
  expect(colors.fg).toBe('rgb(255, 255, 255)');

  // Verify manifest is linked
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBeTruthy();

  // Navigate to Library and create a playlist
  await page.goto('/#/library');
  await page.getByRole('tab', { name: /Playlists/i }).click();
  await page.getByLabel('New playlist name').fill('Event Horizon Mix');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText('Event Horizon Mix').first()).toBeVisible();

  // Navigate to Settings and verify privacy notice
  await page.goto('/#/settings');
  await expect(page.getByText(/Blackwhole collects nothing/i)).toBeVisible();

  // Navigate to Explore & Search
  await page.goto('/#/explore');
  await expect(page.getByRole('heading', { name: 'Explore' })).toBeVisible();

  // Verify zero requests to restricted domains
  for (const url of requestedUrls) {
    for (const domain of BLOCKED_DOMAINS) {
      expect(url).not.toContain(domain);
    }
  }
});
