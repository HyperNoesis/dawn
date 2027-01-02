"""Download manager in a real browser: asks first, the Director works without the model, progress, pause, a screen change, resume by range, ready, remove.
Model servers are faked inside the page, so nothing large is fetched. Run: python3 tests/downloads_e2e.py"""
import functools, http.server, pathlib, re, subprocess, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/' % srv.server_port

FAKE = r"""
(() => {
  // a stand-in sign-in, so js/guard.js lets the app pages open
  localStorage.setItem('sb-test-auth-token', JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_at: 4102444800, user: { id: 't' } }));
  localStorage.setItem('g_onboarded', '1'); localStorage.setItem('ged_tour_v1', '1');
  const real = window.fetch.bind(window), SIZE = 1500000;
  window.fetch = async (input, o = {}) => {
    const url = String(input.url || input);
    if (!/huggingface\.co|cdn\.jsdelivr\.net\/npm\/@huggingface|githubusercontent/.test(url)) return real(input, o);
    const size = /model_quantized/.test(url) ? 6000000 : SIZE / 10;
    if (o.method === 'HEAD') return new Response(null, { headers: { 'content-length': String(size) } });
    const m = /bytes=(\d+)-/.exec((o.headers || {}).Range || ''), from = m ? +m[1] : 0;
    const log = JSON.parse(localStorage.getItem('t.ranges') || '[]'); if (/model_quantized/.test(url)) log.push(from); localStorage.setItem('t.ranges', JSON.stringify(log));
    let at = from;
    const body = new ReadableStream({ async pull(c) {
      await new Promise((r) => setTimeout(r, 60));
      if (o.signal && o.signal.aborted) { c.error(new DOMException('a', 'AbortError')); return; }
      const n = Math.min(262144, size - at); if (n) c.enqueue(new Uint8Array(n)); at += n; if (at >= size) c.close();
    } });
    return new Response(body, { status: m ? 206 : 200, headers: { 'content-length': String(size - from) } });
  };
})();
"""

bad = []
def check(ok, what):
    print(('PASS ' if ok else 'FAIL ') + what)
    if not ok: bad.append(what)

# the eraser's address and fingerprint must stay the same in both places
a, b = (ROOT / 'js/downloads.js').read_text(), (ROOT / 'js/ed/s80-erase.js').read_text()
sha = re.search(r"ERASE_SHA = '([0-9a-f]+)'", a).group(1)
check(sha in b and re.search(r"const ERASE = '([^']+)'", a).group(1) in b, 'eraser address and fingerprint match s80-erase.js')

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    ctx.add_init_script(FAKE)
    page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(page.url.split('/')[-1] + ': ' + str(e)))
    state = lambda: page.evaluate("GenesisDownloads.get('voices')")

    page.goto(BASE + 'editor-pro.html'); page.wait_for_function('window.GenesisDownloads')
    page.evaluate("GenesisDownloads.start('voices', {then: {label: 'Open editor', url: 'editor-pro.html'}})")
    page.wait_for_function("(GenesisDownloads.get('voices')||{}).got > 1200000", timeout=20000)
    check(page.locator('.gdl-pill').is_visible(), 'progress pill shows while downloading')
    page.evaluate("GenesisDownloads.open()")
    page.locator('[data-pack=voices] button', has_text='Pause').click()
    page.screenshot(path='/tmp/dl-paused.png')
    kept = state()
    check(kept['status'] == 'paused' and kept['got'] > 0, 'pause keeps what arrived (%s bytes)' % kept['got'])

    page.goto(BASE + 'mix.html'); page.wait_for_function('window.GenesisDownloads'); page.wait_for_timeout(800)
    check(state()['status'] == 'paused', 'still paused after changing screens')
    page.evaluate("GenesisDownloads.start('voices')")
    page.wait_for_function("n => (GenesisDownloads.get('voices')||{}).got > n", arg=kept['got'] + 1200000, timeout=20000)
    page.goto(BASE + 'library.html'); page.wait_for_function('window.GenesisDownloads')
    page.wait_for_function("(GenesisDownloads.get('voices')||{}).status === 'done'", timeout=30000)
    ranges = page.evaluate("JSON.parse(localStorage.getItem('t.ranges'))")
    check(len(ranges) >= 3 and ranges[0] == 0 and all(r > 0 for r in ranges[1:]), 'resumes from where it stopped, never from zero %s' % ranges)
    check(page.evaluate("GenesisDownloads.has('voices')"), 'files are on the phone')
    check(page.locator('.gdl-banner').is_visible(), 'ready notice shows')
    check(state()['got'] == state()['total'], 'final size adds up')
    page.evaluate("GenesisDownloads.remove('voices')")
    check(not page.evaluate("GenesisDownloads.has('voices')"), 'remove deletes the files')

    # a feature that needs a model asks first; "Not now" fetches nothing
    page.goto(BASE + 'editor-pro.html'); page.wait_for_selector('.pcard.new')
    page.evaluate("localStorage.removeItem('t.ranges'); window.said = ''; GenesisDownloads.ensure('voices').then(() => window.said = 'got', (e) => window.said = e.message); 0")
    sheet = page.locator('dialog.gdl-sheet'); sheet.wait_for()
    check(re.search(r'Download about [\d.]+ MB\?', sheet.inner_text()) and 'Text to speech voices' in sheet.inner_text(), 'asks first, naming it and its size')
    sheet.locator('button', has_text='Not now').click(); page.wait_for_function('window.said')
    check('cancelled' in page.evaluate('window.said') and not page.evaluate("localStorage.getItem('t.ranges')"), 'Not now fetches nothing')

    # the Director with no speech model
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x240:rate=24:duration=6', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=6', '-shortest', '-c:v', 'libvpx', '-c:a', 'libopus', '/tmp/dir.webm'], check=True)
    page.locator('#autoPick').set_input_files('/tmp/dir.webm'); page.wait_for_selector('.dr-go', timeout=30000)
    def direct():
        page.evaluate("()=>{EdUI.selectClip(null);EdUI.openTool('director')}"); page.wait_for_selector('.dr-say')
        n = page.evaluate('EdUI.S.hist.u.length'); page.press('.dr-say', 'Enter'); return n
    def edited(n): page.wait_for_function("n => EdUI.S.hist.u.length > n && !document.querySelector('.dr-wait')", arg=n, timeout=60000)
    n = direct(); sheet.wait_for()
    check('Captions speech model' in sheet.inner_text() and 'MB' in sheet.inner_text(), 'Director asks before the speech model')
    page.screenshot(path='/tmp/dl-ask.png')
    sheet.locator('button', has_text='Not now').click(); edited(n)
    check(not page.evaluate("localStorage.getItem('t.ranges')") and not page.evaluate("GenesisDownloads.has('captions-tiny')"), 'Director cuts without any model download')
    edited(direct())
    check(page.locator('dialog.gdl-sheet').count() == 0, 'and does not ask again')

    for name in ['editor-pro.html', 'mix.html', 'library.html']:
        page.goto(BASE + name); page.wait_for_timeout(1200)
        if page.url.split('/')[-1].startswith(name):
            check(page.evaluate('!!window.GenesisDownloads'), 'manager loads on ' + name)
    ours = [e for e in errors if re.search('download|gdl|GenesisDownloads', e, re.I)]
    check(not errors, 'no page errors %s' % errors[:6])
    browser.close()
srv.shutdown()
print('FAILED: %d' % len(bad) if bad else 'ALL PASSED')
sys.exit(1 if bad else 0)
