// Genesis Editor responsive UI smoke audit.
// Opens the real editor, creates a temporary local project, exercises primary panels,
// and checks the workbench geometry at phone, tablet and desktop viewports.
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PW_LIB || 'playwright');

const root = path.resolve(__dirname, '../..');
const out = path.join(root, 'artifacts', 'editor-ui');
fs.mkdirSync(out, { recursive: true });
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.m4a': 'audio/mp4'
};

const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch (_) { res.writeHead(400); return res.end('Bad URL'); }
  if (pathname === '/') pathname = '/editor-pro.html';
  const file = path.resolve(root, '.' + pathname);
  if ((file !== root && !file.startsWith(root + path.sep)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('Not found');
  }
  res.writeHead(200, {
    'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
    'Cache-Control': 'no-store'
  });
  fs.createReadStream(file).pipe(res);
});

const VIEWS = [
  { name: 'phone-narrow', width: 320, height: 720, mobile: true },
  { name: 'phone', width: 390, height: 844, mobile: true },
  { name: 'phone-wide', width: 414, height: 896, mobile: true },
  { name: 'tablet', width: 768, height: 1024, mobile: true },
  { name: 'tablet-large', width: 820, height: 1180, mobile: true },
  { name: 'laptop', width: 1024, height: 768, mobile: false },
  { name: 'desktop', width: 1440, height: 900, mobile: false }
];
const failures = [];
function check(condition, label, detail) {
  if (!condition) failures.push({ label, detail: detail || null });
  console.log((condition ? 'PASS ' : 'FAIL ') + label + (detail ? ' ' + JSON.stringify(detail) : ''));
}

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: [
      '--no-sandbox',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--autoplay-policy=no-user-gesture-required'
    ]
  });
  const report = { generatedAt: new Date().toISOString(), views: {}, failures };
  try {
    for (const view of VIEWS) {
      const context = await browser.newContext({
        viewport: { width: view.width, height: view.height },
        serviceWorkers: 'block',
        hasTouch: view.mobile,
        isMobile: view.mobile,
        reducedMotion: 'reduce'
      });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      try {
        await page.goto(base + '/editor-pro.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForFunction(() => {
          const home = document.querySelector('#home');
          return !!(window.EdUI && home && !home.hidden);
        }, null, { timeout: 45000 });
        await page.screenshot({ path: path.join(out, view.name + '-project-home.png'), fullPage: false });

        await page.locator('#btnNew').click();
        await page.locator('.mcard').waitFor({ state: 'visible', timeout: 10000 });
        await page.locator('.mcard input.txt').fill('Genesis UI audit');
        await page.locator('.mcard .btn.key').click();
        await page.waitForFunction(() => {
          const studio = document.querySelector('#studio');
          return !!(studio && !studio.hidden && window.EdUI && window.EdUI.S && window.EdUI.S.p);
        }, null, { timeout: 30000 });
        // A fresh project opens the Media sheet by design. Close it first so the
        // compact phone/tablet tool rail is exposed for the panel navigation pass.
        await page.locator('#sheetClose').click();
        await page.waitForSelector('#tools > .tool', { state: 'visible', timeout: 15000 });

        const panelChecks = {};
        for (const label of ['Media', 'Text', 'Audio', 'Effects', 'Captions']) {
          const button = page.locator('#tools > .tool').filter({ hasText: label }).first();
          if (await button.count()) {
            await button.click();
            await page.waitForFunction(() => {
              const title = document.querySelector('#sheetTitle');
              return !!(title && title.textContent.trim());
            }, null, { timeout: 10000 });
            panelChecks[label] = await page.locator('#sheetTitle').textContent();
            // Close each sheet so the compact rail returns before the next tool is selected.
            await page.locator('#sheetClose').click();
          }
        }
        await page.screenshot({ path: path.join(out, view.name + '-editor-media.png'), fullPage: false });

        const metrics = await page.evaluate(() => {
          const rect = (selector) => {
            const element = document.querySelector(selector);
            if (!element) return null;
            const box = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
              width: Math.round(box.width * 10) / 10,
              height: Math.round(box.height * 10) / 10,
              display: style.display,
              visibility: style.visibility
            };
          };
          const links = [...document.querySelectorAll('link[rel="stylesheet"]')].map((link) => link.getAttribute('href') || '');
          return {
            horizontalOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            homeVisible: !document.querySelector('#home').hidden,
            studioVisible: !document.querySelector('#studio').hidden,
            stage: rect('#stage'),
            canvas: rect('#cv'),
            timeline: rect('#tl'),
            ruler: rect('#studio .tl-ruler'),
            addMedia: rect('#studio .tl-add'),
            mediaDock: rect('#editorMediaDock'),
            toolButton: rect('#tools > .tool'),
            imageToolVisible: [...document.querySelectorAll('#tools > .tool')].some((button) => button.textContent.trim() === 'Image'),
            homeNewActionBackground: getComputedStyle(document.querySelector('#home #btnNew')).backgroundColor,
            homeActionsOverflow: (() => { const row = document.querySelector('#home .hactions'); return row ? row.scrollWidth - row.clientWidth : 0; })(),
            mobileMoreVisible: (() => { const el = document.querySelector('#studio .ew-more-trigger'); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.right <= innerWidth + 1 && r.left >= -1; })(),
            viewportAllowsZoom: !/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:[;\s]|$)/i.test(document.querySelector('meta[name="viewport"]')?.content || ''),
            signatureLoaded: links.some((href) => href.endsWith('editor-signature.css')),
            detailSystemLoaded: links.some((href) => href.endsWith('editor-detail-system.css')),
            craftSystemLoaded: links.some((href) => href.endsWith('editor-craft.css'))
          };
        });
        report.views[view.name] = { viewport: [view.width, view.height], metrics, panelChecks, pageErrors };
        check(metrics.horizontalOverflow <= 1, view.name + ': no horizontal page overflow', metrics.horizontalOverflow);
        check(metrics.studioVisible && metrics.stage && metrics.stage.width > 0 && metrics.stage.height > 0,
          view.name + ': editor stage is visible', metrics.stage);
        check(metrics.canvas && metrics.canvas.width > 0 && metrics.canvas.height > 0,
          view.name + ': preview canvas has layout dimensions', metrics.canvas);
        check(metrics.signatureLoaded && metrics.detailSystemLoaded && metrics.craftSystemLoaded,
          view.name + ': all editor design layers are linked', { signature: metrics.signatureLoaded, detail: metrics.detailSystemLoaded, craft: metrics.craftSystemLoaded });
        check(metrics.viewportAllowsZoom, view.name + ': browser zoom remains available', metrics.viewportAllowsZoom);
        check(metrics.homeNewActionBackground !== 'rgba(0, 0, 0, 0)', view.name + ': project browser primary action has a visible surface', metrics.homeNewActionBackground);
        check(metrics.homeActionsOverflow <= 1, view.name + ': project browser actions wrap without clipping', metrics.homeActionsOverflow);
        if (view.mobile) check(metrics.mobileMoreVisible, view.name + ': More tools stays discoverable in the toolbar', metrics.mobileMoreVisible);
        check(metrics.imageToolVisible, view.name + ': Image Studio is discoverable in the tool rail', metrics.imageToolVisible);
        check(panelChecks.Media && panelChecks.Text && panelChecks.Audio && panelChecks.Effects,
          view.name + ': primary editing panels open', Object.keys(panelChecks));
        if (view.mobile) {
          check(metrics.ruler && metrics.ruler.height >= 48, view.name + ': timeline ruler preserves a 48px touch row', metrics.ruler);
          check(metrics.toolButton && metrics.toolButton.height >= 48, view.name + ': primary tool rail remains touch-sized', metrics.toolButton);
          check(metrics.addMedia && metrics.addMedia.width >= 44 && metrics.addMedia.height >= 44,
            view.name + ': timeline add-media control is at least 44px', metrics.addMedia);
        }
        if (view.width >= 1200) {
          check(metrics.mediaDock && metrics.mediaDock.width > 0 && metrics.mediaDock.height > 0,
            'desktop: project/media dock is visible', metrics.mediaDock);
        }
        check(pageErrors.length === 0, view.name + ': no uncaught page errors', pageErrors.slice(0, 8));
      } catch (error) {
        failures.push({ label: view.name + ': browser journey completed', detail: error.message });
        console.error('FAIL ' + view.name + ': browser journey completed ' + error.stack);
        report.views[view.name] = { pageErrors, journeyError: error.message };
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(failures.length ? failures.length + ' editor UI audit check(s) failed' : 'All editor UI audit checks passed');
  process.exitCode = failures.length ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  server.close();
  process.exitCode = 2;
});
