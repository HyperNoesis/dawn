# The editor uploads an export and gets a review link (stand-in database).
import asyncio, subprocess, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
JS = """async () => { const log = []; window.__gsSb = { auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) },
  storage: { from: () => ({ upload: async (p) => { log.push(p); return {}; }, remove: async () => ({}) }) },
  from: () => ({ insert: () => ({ select: () => ({ single: async () => ({ data: { id: 'abc' } }) }) }) }) };
  window.supabase = window.supabase || {}; return { url: await EdTeamShare.review(new Blob(['x'], { type: 'video/mp4' }), 'Cut'), log }; }"""
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8771'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); pg = await b.new_page(service_workers='block'); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await asyncio.sleep(1); await pg.goto('http://localhost:8771/editor-pro.html'); await pg.wait_for_function('window.EdTeamShare')
            r = await pg.evaluate(JS)
            assert r['url'].endswith('review.html?r=abc') and r['log'][0].startswith('me/') and r['log'][0].endswith('.mp4') and not errs, (r, errs)
            print('share e2e ok'); await b.close()
    finally: srv.terminate()
asyncio.run(main())
