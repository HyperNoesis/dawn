const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

// BASE_URL is the landing page itself (the workflow points it at the live site).
const BASE_URL = process.env.BASE_URL || 'https://genesis-studio.onrender.com/';
const OUT = path.resolve('artifacts');
const ASSETS = [
  'assets/landing/green-model.webp',
  'assets/landing/cutout-amara.webp',
  'assets/landing/spot-wall.webp',
  'assets/landing/sunset.webp',
  'assets/landing/midnight.webp',
  'assets/landing/soundstage.webp',
  'assets/landing/gallery-chair.webp',
  'assets/landing/audio-joy.webp',
  'assets/landing/blur-focus.webp',
];

function assert(condition, message, detail) {
  if (!condition) throw new Error(message + (detail ? ': ' + JSON.stringify(detail) : ''));
  console.log('PASS ' + message + (detail ? ' ' + JSON.stringify(detail) : ''));
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
  });
  const results = [];
  try {
    for (const viewport of [
      { name: 'desktop', width: 1440, height: 1000 },
      { name: 'mobile', width: 390, height: 844 },
    ]) {
      const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', error => pageErrors.push(error.message));

      // The host may still be serving an older build right after a deploy, so retry for a while.
      let loaded = false;
      for (let attempt = 0; attempt < 18; attempt++) {
        try {
          await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
          if (await page.locator('#hero h1').count() && await page.locator('#wall .card').count()) { loaded = true; break; }
        } catch (error) {
          console.log('WAIT ' + viewport.name + ' ' + (attempt + 1) + ': ' + error.message);
        }
        await page.waitForTimeout(5000);
      }
      assert(loaded, 'The current landing page is being served', viewport.name);
      await page.locator('#hero h1').waitFor({ state: 'visible', timeout: 30000 });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const assetResults = await page.evaluate(async paths => Promise.all(paths.map(async asset => {
        try {
          const response = await fetch(new URL(asset, location.href), { cache: 'no-store' });
          return { asset, status: response.status, type: response.headers.get('content-type') || '' };
        } catch (error) {
          return { asset, status: 0, error: String(error) };
        }
      })), ASSETS);
      const badAssets = assetResults.filter(item => item.status !== 200 || !item.type.includes('image'));
      assert(badAssets.length === 0, 'All ' + ASSETS.length + ' landing images return HTTP 200 as images', badAssets);

      await page.waitForTimeout(800);
      const layout = await page.evaluate(() => {
        const onScreen = el => { const r = el.getBoundingClientRect(); return r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && r.top >= 0 && r.bottom <= innerHeight; };
        return {
          viewportWidth: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          ctaOnFirstScreen: [...document.querySelectorAll('#heroCta, #dock .btn')].some(onScreen),
          roomButtonsOnFirstScreen: [...document.querySelectorAll('#rooms button')].filter(onScreen).length,
          wallCards: document.querySelectorAll('#wall .card').length,
        };
      });
      console.log('LAYOUT ' + viewport.name + ' ' + JSON.stringify(layout));
      await page.screenshot({ path: path.join(OUT, 'genesis-landing-' + viewport.name + '-top.png') });
      await page.locator('#rooms button').nth(1).click();
      await page.waitForTimeout(600);
      const room = await page.locator('#roomName').innerText();
      await page.locator('#tools').scrollIntoViewIfNeeded();
      await page.screenshot({ path: path.join(OUT, 'genesis-landing-' + viewport.name + '-tools.png') });

      assert(layout.documentWidth <= layout.viewportWidth + 1, viewport.name + ' has no horizontal overflow', layout);
      assert(layout.ctaOnFirstScreen, 'The main button is on the first screen', viewport.name);
      assert(layout.roomButtonsOnFirstScreen === 5, 'All five room buttons are on the first screen', viewport.name);
      assert(layout.wallCards >= 10, 'The wall of rooms is filled', viewport.name);
      assert(room === 'Sunset room', 'Tapping a room changes the stage', room);
      assert(pageErrors.length === 0, 'No uncaught browser JavaScript errors', pageErrors);

      results.push({ viewport, layout, assetResults, pageErrors });
      await context.close();
    }
    fs.writeFileSync(path.join(OUT, 'audit-results.json'), JSON.stringify({ baseUrl: BASE_URL, results }, null, 2));
    console.log('Landing visual audit passed. Screenshots are in artifacts/.');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
