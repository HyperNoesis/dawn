const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASE_URL = process.env.BASE_URL || 'https://genesis-studio-live.onrender.com/';
const OUT = path.resolve('artifacts');
const ASSETS = [
  'assets/landing/person.webp',
  'assets/landing/room-podcast.webp',
  'assets/landing/room-talkshow.webp',
  'assets/landing/room-classroom.webp',
  'assets/landing/room-library.webp',
  'assets/landing/room-tech.webp',
  'assets/landing/room-terrace.webp',
  'assets/landing/room-stage.webp',
  'assets/landing/room-sports.webp',
  'assets/landing/room-living.webp',
  'assets/landing/room-minimal.webp',
];

function assert(condition, message, detail) {
  if (!condition) throw new Error(message + (detail ? ': ' + JSON.stringify(detail) : ''));
  console.log('PASS ' + message + (detail ? ' ' + JSON.stringify(detail) : ''));
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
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

      // Wait for Render to serve the merged version, not a cached older page.
      let loaded = false;
      for (let attempt = 0; attempt < 18; attempt++) {
        try {
          await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
          if (await page.locator('#room-gallery').count()) { loaded = true; break; }
        } catch (error) {
          console.log('WAIT ' + viewport.name + ' ' + (attempt + 1) + ': ' + error.message);
        }
        await page.waitForTimeout(5000);
      }
      assert(loaded, 'Render serves the image-integrated landing page', viewport.name);
      await page.locator('#hero h1').waitFor({ state: 'visible', timeout: 30000 });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      // Reveal every scroll-in section before taking a full-page capture.
      await page.locator('.rv').evaluateAll(nodes => nodes.forEach(node => node.classList.add('on')));

      const assetResults = await page.evaluate(async paths => Promise.all(paths.map(async asset => {
        try {
          const response = await fetch(new URL(asset, location.origin + '/'), { cache: 'no-store' });
          return { asset, status: response.status, type: response.headers.get('content-type') || '' };
        } catch (error) {
          return { asset, status: 0, error: String(error) };
        }
      })), ASSETS);
      const badAssets = assetResults.filter(item => item.status !== 200 || !item.type.includes('image'));
      assert(badAssets.length === 0, 'All 11 prepared image assets return HTTP 200 as images', badAssets);

      await page.locator('.proof-visual img').evaluate(img => img.decode());
      const galleryImages = await page.locator('.room-gallery img').all();
      for (const image of galleryImages) {
        await image.scrollIntoViewIfNeeded();
        await image.evaluate(img => img.decode());
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(800);

      const layout = await page.evaluate(() => {
        const proof = document.querySelector('.proof-visual');
        const proofImage = proof && proof.querySelector('img');
        const proofRect = proof && proof.getBoundingClientRect();
        const imageRect = proofImage && proofImage.getBoundingClientRect();
        const proofStyle = proof && getComputedStyle(proof);
        const proofContent = proofRect && proofStyle ? {
          left: proofRect.left + parseFloat(proofStyle.borderLeftWidth),
          top: proofRect.top + parseFloat(proofStyle.borderTopWidth),
          right: proofRect.right - parseFloat(proofStyle.borderRightWidth),
          bottom: proofRect.bottom - parseFloat(proofStyle.borderBottomWidth)
        } : null;
        const tiles = [...document.querySelectorAll('.room-tile')].map(tile => {
          const image = tile.querySelector('img');
          const rect = tile.getBoundingClientRect();
          const style = image && getComputedStyle(image);
          return { width: Math.round(rect.width), height: Math.round(rect.height), objectFit: style && style.objectFit, loaded: !!image && image.complete && image.naturalWidth > 0 };
        });
        return {
          viewportWidth: innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth + 1,
          overflowOffenders: [...document.querySelectorAll('body *')].map(el => {
            const rect = el.getBoundingClientRect();
            return { tag: el.tagName.toLowerCase(), id: el.id || '', className: typeof el.className === 'string' ? el.className.slice(0, 90) : '', left: Math.round(rect.left), right: Math.round(rect.right), width: Math.round(rect.width) };
          }).filter(item => item.width > 0 && (item.right > innerWidth + 1 || item.left < -1)).slice(0, 12),
          placeholderRemoved: !document.body.innerText.includes('STUDIO PREVIEW SLOT') && !document.body.innerText.includes('Studio screenshot slot'),
          proofImageLoaded: !!proofImage && proofImage.complete && proofImage.naturalWidth > 0,
          proofImageFillsPanel: !!proofContent && !!imageRect
            && Math.abs(imageRect.left - proofContent.left) <= 1
            && Math.abs(imageRect.top - proofContent.top) <= 1
            && Math.abs(imageRect.right - proofContent.right) <= 1
            && Math.abs(imageRect.bottom - proofContent.bottom) <= 1,
          proofRect: proofRect && { left: Math.round(proofRect.left), top: Math.round(proofRect.top), width: Math.round(proofRect.width), height: Math.round(proofRect.height) },
          proofContentRect: proofContent && { left: Math.round(proofContent.left), top: Math.round(proofContent.top), width: Math.round(proofContent.right - proofContent.left), height: Math.round(proofContent.bottom - proofContent.top) },
          proofImageRect: imageRect && { left: Math.round(imageRect.left), top: Math.round(imageRect.top), width: Math.round(imageRect.width), height: Math.round(imageRect.height) },
          proofObjectFit: proofImage && getComputedStyle(proofImage).objectFit,
          galleryTiles: tiles,
          galleryCount: tiles.length,
          webglState: document.documentElement.classList.contains('gl-ready') ? 'ready' : (document.documentElement.classList.contains('nogl') ? 'fallback' : 'initializing')
        };
      });
      console.log('LAYOUT ' + viewport.name + ' ' + JSON.stringify(layout));
      await page.screenshot({ path: path.join(OUT, 'genesis-landing-' + viewport.name + '-debug.png'), fullPage: true, animations: 'disabled' });
      fs.writeFileSync(path.join(OUT, 'layout-' + viewport.name + '.json'), JSON.stringify(layout, null, 2));
      await page.locator('#rooms').scrollIntoViewIfNeeded();
      await page.waitForTimeout(900);
      await page.screenshot({ path: path.join(OUT, 'genesis-landing-' + viewport.name + '-room-stage.png'), animations: 'disabled' });
      await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      assert(layout.noHorizontalOverflow, viewport.name + ' has no horizontal overflow', { viewportWidth: layout.viewportWidth, documentWidth: layout.documentWidth, overflowOffenders: layout.overflowOffenders });
      assert(layout.placeholderRemoved, 'Studio screenshot placeholder is removed', viewport.name);
      assert(layout.proofImageLoaded && layout.proofImageFillsPanel && layout.proofObjectFit === 'cover', 'Creator image fills the entire preview panel', { viewport: viewport.name, proofObjectFit: layout.proofObjectFit });
      assert(layout.galleryCount === 4 && layout.galleryTiles.every(tile => tile.loaded && tile.objectFit === 'cover' && tile.width > 0 && tile.height > 0), 'All four room gallery images fill their cards', layout.galleryTiles);
      assert(layout.webglState !== 'initializing', '3D room stage or its image fallback is ready', { viewport: viewport.name, state: layout.webglState });
      assert(pageErrors.length === 0, 'No uncaught browser JavaScript errors', pageErrors);

      const suffix = viewport.name;
      await page.screenshot({ path: path.join(OUT, 'genesis-landing-' + suffix + '-full.png'), fullPage: true, animations: 'disabled' });
      await page.locator('#room-gallery').screenshot({ path: path.join(OUT, 'genesis-landing-' + suffix + '-rooms.png'), animations: 'disabled' });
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
