// [yt-patch] Playwright E2E test with mocked YouTube Data API v3 and mocked official IFrame API
import { expect, test } from '@playwright/test';

const FORBIDDEN_YT_ENDPOINTS = ['youtubei', 'innertube', 'ytdl', 'invidious', 'piped', 'googlevideo.com'];

test('YouTube Official Embed E2E: add key, search, play, pause, seek, auto-skip 150, and flag-off fallback', async ({
  page,
}) => {
  const requestedUrls: string[] = [];
  page.on('request', (req) => requestedUrls.push(req.url().toLowerCase()));

  // Mock official YouTube Data API v3
  await page.route('https://www.googleapis.com/youtube/v3/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/search?')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [{ id: { videoId: 'ytBlocked150' } }, { id: { videoId: 'ytPlayable1' } }],
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        items: [
          {
            id: 'ytBlocked150',
            snippet: {
              title: 'Restricted Track (Official Video)',
              channelTitle: 'Test Music',
              thumbnails: { high: { url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=' } },
            },
            contentDetails: { duration: 'PT3M10S' },
            status: { embeddable: true, privacyStatus: 'public' },
          },
          {
            id: 'ytPlayable1',
            snippet: {
              title: 'Inkem Inkem (Lyrical) - Geetha Govindam',
              channelTitle: 'Aditya Music',
              thumbnails: { high: { url: 'data:image/gif;base64,R0lGODlhAQABAIAAAAUEBAAAACwAAAAAAQABAAACAkQBADs=' } },
            },
            contentDetails: { duration: 'PT4M05S' },
            status: { embeddable: true, privacyStatus: 'public' },
          },
        ],
      }),
    });
  });

  // Mock official YouTube IFrame API script
  await page.route('https://www.youtube.com/iframe_api', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: `
        window.__ytFakeCalls = [];
        window.YT = {
          PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
          Player: function(el, opts) {
            var currentId = opts.videoId;
            var currentTime = 0;
            var state = 1;
            var self = {
              playVideo: function() { state = 1; window.__ytFakeCalls.push('play:' + currentId); opts.events.onStateChange({ data: 1, target: self }); },
              pauseVideo: function() { state = 2; window.__ytFakeCalls.push('pause'); opts.events.onStateChange({ data: 2, target: self }); },
              stopVideo: function() { state = 2; window.__ytFakeCalls.push('stop'); },
              seekTo: function(s) { currentTime = s; window.__ytFakeCalls.push('seek:' + s); },
              setVolume: function(v) { window.__ytFakeCalls.push('vol:' + v); },
              mute: function() {},
              unMute: function() {},
              setPlaybackRate: function(r) { window.__ytFakeCalls.push('rate:' + r); },
              getPlaybackRate: function() { return 1; },
              getCurrentTime: function() { return currentTime; },
              getDuration: function() { return 245; },
              getVideoLoadedFraction: function() { return 0.5; },
              getPlayerState: function() { return state; },
              loadVideoById: function(id) {
                currentId = id;
                window.__ytFakeCalls.push('load:' + id);
                if (id === 'ytBlocked150') {
                  opts.events.onError({ data: 150, target: self });
                } else {
                  opts.events.onStateChange({ data: 1, target: self });
                }
              },
              cueVideoById: function(id) { currentId = id; },
              destroy: function() {},
              getIframe: function() { return el; }
            };
            setTimeout(function() {
              opts.events.onReady({ target: self });
              if (currentId === 'ytBlocked150') {
                opts.events.onError({ data: 150, target: self });
              }
            }, 30);
            return self;
          }
        };
        if (window.onYouTubeIframeAPIReady) window.onYouTubeIframeAPIReady();
      `,
    });
  });

  await page.addInitScript(() => {
    sessionStorage.setItem('bw_intro_shown', '1');
  });

  await page.goto('/');
  // Wait for first-run onboarding dialog (appears after ~100ms when intro skipped) and dismiss
  const skipBtn = page.getByRole('button', { name: /Skip for now/i });
  await skipBtn.waitFor({ state: 'visible', timeout: 5000 });
  await skipBtn.click();

  // Add API key in Settings
  await page.goto('/#/settings');
  await page.getByLabel('YouTube Data API v3 Key').fill('AIzaMockKeyForE2E12345');
  await page.getByRole('button', { name: 'Save YouTube Key' }).click();

  // Search for Telugu love songs
  await page.goto('/#/search');
  await page.getByLabel('Search music and radio').fill('telugu love songs');
  await page.getByLabel('Search music and radio').press('Enter');

  // Wait for tracks to appear and click Play on first track (ytBlocked150 -> auto-skips to ytPlayable1)
  await expect(page.getByText('Restricted Track')).toBeVisible({ timeout: 8000 });
  await page.getByRole('button', { name: /Play Restricted Track/i }).click();

  // Confirm visible YouTube container >= 200x200
  const ytBox = page.getByTestId('youtube-video-container').locator('div').first();
  await expect(ytBox).toBeVisible({ timeout: 8000 });
  const dims = await ytBox.boundingBox();
  expect(dims?.width).toBeGreaterThanOrEqual(200);
  expect(dims?.height).toBeGreaterThanOrEqual(200);

  // Wait for auto-skip from ytBlocked150 to ytPlayable1
  await expect(page.getByText(/Inkem Inkem/i).first()).toBeVisible({ timeout: 8000 });

  // Verify pause, seek, and next controls drive YouTubeDriver
  await page.getByRole('button', { name: 'Pause' }).first().click();
  const seekSlider = page.getByLabel('Seek track position').first();
  await seekSlider.fill('60');
  await seekSlider.dispatchEvent('mouseup');
  await page.getByRole('button', { name: 'Next track' }).first().click();

  const calls = await page.evaluate(() => (window as unknown as { __ytFakeCalls?: string[] }).__ytFakeCalls ?? []);
  expect(calls.some((c) => c.startsWith('load:ytPlayable1') || c.startsWith('play:ytPlayable1'))).toBe(true);
  expect(calls).toContain('pause');
  expect(calls.some((c) => c.startsWith('seek:'))).toBe(true);

  // Disable featureYouTube flag and verify YouTube UI hides cleanly
  await page.goto('/#/settings');
  await page.getByRole('tab', { name: /Data/i }).click();
  await page.getByLabel('Enable YouTube (Official Embed) provider').uncheck();
  await page.getByRole('tab', { name: /Sources/i }).click();
  await expect(page.getByLabel('YouTube Data API v3 Key')).not.toBeVisible();

  // Verify network audit
  for (const url of requestedUrls) {
    for (const bad of FORBIDDEN_YT_ENDPOINTS) {
      expect(url).not.toContain(bad);
    }
  }
});
