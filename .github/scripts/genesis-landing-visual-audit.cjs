const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

// BASE_URL is the landing page itself (the workflow points it at the live site).
const BASE_URL = process.env.BASE_URL || 'https://genesis-studio.onrender.com/';
const OUT = path.resolve('artifacts');
const ASSETS = [
  'assets/landing/spot-wall.webp',
  'assets/landing/midnight.webp',
  'assets/landing/sunset.webp',
  'assets/landing/soundstage.webp',
  'assets/landing/gallery-chair.webp',
  'assets/landing/home-desk.webp',
  'assets/landing/cutout-amara.webp',
  'assets/landing/joy.webp',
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
          if (await page.locator('#hero h1').count() && await page.locator('#close .close-photo img').count()) { loaded = true; break; }
        } catch (error) {
          console.log('WAIT ' + viewport.name + ' ' + (attempt + 1) + ': ' + error.message);
        }
        await page.waitForTimeout(5000);
      }
      assert(loaded, 'The current landing page is being served', viewport.name);
      await page.locator('#hero h1').waitFor({ state: 'visible', timeout: 30000 });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      // Reveal every scroll-in section before measuring.
      await page.locator('.rv').evaluateAll(nodes => nodes.forEach(node => node.classList.add('on')));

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

      // The 3D stage settles on either "gl-ready" or the "nogl" image fallback.
      let webglState = 'initializing';
      for (let i = 0; i < 40 && webglState === 'initializing'; i++) {
        webglState = await page.evaluate(() => document.documentElement.classList.contains('gl-ready') ? 'ready' : (document.documentElement.classList.contains('nogl') ? 'fallback' : 'initializing'));
        if (webglState === 'initializing') await page.waitForTimeout(500);
      }

      const closeImg = page.locator('#close .close-photo img');
      await closeImg.scrollIntoViewIfNeeded();
      await closeImg.evaluate(img => img.decode());
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(600);

      const layout = await page.evaluate(() => {
        const cta = document.querySelector('#hero .hero-copy .btn-p');
        const ctaRect = cta && cta.getBoundingClientRect();
        const photo = document.querySelector('#close .close-photo');
        const img = photo && photo.querySelector('img');
        const text = document.body.innerText;
        return {
          viewportWidth: innerWidth,
          viewportHeight: innerHeight,
          documentWidth: document.documentElement.scrollWidth,
          noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
          overflowOffenders: [...document.querySelectorAll('body *')].map(el => {
            const rect = el.getBoundingClientRect();
            return { tag: el.tagName.toLowerCase(), id: el.id || '', className: typeof el.className === 'string' ? el.className.slice(0, 90) : '', left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width) };
          }).filter(item => item.width > 0 && (item.right > innerWidth + 1 || item.left < -1)).slice(0, 12),
          heroCtaBottom: ctaRect ? Math.round(ctaRect.bottom) : null,
          closePhotoLoaded: !!img && img.complete && img.naturalWidth > 0,
          closePhotoCover: !!img && getComputedStyle(img).objectFit === 'cover',
          closePhotoSrc: img && (img.currentSrc || img.src).split('/').pop(),
          noPlaceholders: !/STUDIO PREVIEW SLOT|Studio screenshot slot|lorem ipsum/i.test(text),
          roomsStagePresent: !!document.querySelector('#rooms #stage'),
          roomChips: document.querySelectorAll('#roomChips .chip').length,
        };
      });
      layout.webglState = webglState;
      console.log('LAYOUT ' + viewport.name + ' ' + JSON.stringify(layout));
      fs.writeFileSync(path.join(OUT, 'layout-' + viewport.name + '.json'), JSON.stringify(layout, null, 2));

      await page.screenshot({ path: path.join(OUT, 'genesis-landing-' + viewport.name + '-top.png'), animations: 'disabled' });
      await page.locator('#rooms').scrollIntoViewIfNeeded();
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(OUT, 'genesis-landing-' + viewport.name + '-rooms.png'), animations: 'disabled' });
      await closeImg.scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(OUT, 'genesis-landing-' + viewport.name + '-close.png'), animations: 'disabled' });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));

      assert(layout.noHorizontalOverflow, viewport.name + ' has no horizontal overflow', { viewportWidth: layout.viewportWidth, documentWidth: layout.documentWidth, overflowOffenders: layout.overflowOffenders });
      assert(layout.noPlaceholders, 'No placeholder text left on the page', viewport.name);
      assert(layout.heroCtaBottom !== null && layout.heroCtaBottom <= layout.viewportHeight, 'The main button is on the first screen', { viewport: viewport.name, bottom: layout.heroCtaBottom, height: layout.viewportHeight });
      assert(layout.closePhotoLoaded && layout.closePhotoCover, 'Closing portrait loads and fills its frame', { viewport: viewport.name, file: layout.closePhotoSrc });
      assert(layout.roomsStagePresent && layout.roomChips >= 4, 'Room stage and room buttons are present', { viewport: viewport.name, chips: layout.roomChips });
      assert(layout.webglState !== 'initializing', '3D room stage or its image fallback is ready', { viewport: viewport.name, state: layout.webglState });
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
