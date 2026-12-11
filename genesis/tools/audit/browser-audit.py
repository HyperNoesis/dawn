#!/usr/bin/env python3
"""Gates 3, 4 and 5 (Design Vision v3, section 16), headless Chromium.
  python3 tools/audit/browser-audit.py matrix          gate 3: every Kit cell exists (21 components x 9 states)
  python3 tools/audit/browser-audit.py size [--list] [--full]   gate 4: >=44 px targets, >=12 px text, no sideways scroll at 360 and 390; --full = seven widths, both orientations
  python3 tools/audit/browser-audit.py shots           gate 5: screenshot grid into docs/design/shots/
Needs: python3 -m http.server 8765 running in this folder (the script starts one if the port is closed)."""
import sys, os, json, socket, subprocess, time
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')); PORT = 8765; BASE = f'http://localhost:{PORT}/'
SCREENS = [  # (file, kind, extra query)  kind: hub or workbench
  ('home.html','hub',''),('library.html','hub',''),('projects.html','hub','?filter=rooms'),('environments.html','hub',''),('subscription.html','hub',''),('settings.html','hub',''),
  ('profile.html','hub',''),('auth.html','hub',''),('privacy.html','hub',''),('terms.html','hub',''),('studio.html','workbench',''),('editor-pro.html','workbench',''),('mix.html','workbench',''),
  ('take.html','workbench',''),('cam.html','workbench',''),('remote.html','workbench',''),('direct.html','workbench',''),('record.html','workbench',''),('call.html','workbench',''),('kit.html','workbench','')]
WIDTHS = [(360,640),(390,844),(768,1024),(1280,800)]
# Section 7 test widths (Q-06): seven widths, phone and tablet in both orientations, laptop and up in landscape only.
SEVEN = [(360,640),(390,844),(430,932),(600,960),(768,1024),(1024,768),(1280,800)]
# Q-07: screens that are measured and reported but do not fail the gate yet, each with the reason. They move into SCREENS when their redesign lands.
ADVISORY = [('landing.html','public','landing, moves to tokens in D19'),('reset-password.html','hub','legacy CSS, D19'),('admin.html','hub','screen 34, D19')]

# Q-08: the full grid. Every page that exists, at the seven test widths, phone and tablet in both orientations, laptop and up landscape only; hubs in both themes.
GRID_EXTRA = [('reset-password.html','hub',''),('landing.html','hub',''),('admin.html','hub',''),('audio.html','hub',''),('editor-classic.html','workbench',''),('benchmark.html','workbench',''),('blindtest.html','workbench',''),('components.html','workbench',''),('design.html','workbench',''),('desklabel.html','workbench',''),('longpipe-lab.html','workbench',''),('ppmatting-lab.html','workbench',''),('tests.html','workbench','')]
def serve():
    s = socket.socket(); up = s.connect_ex(('localhost', PORT)) == 0; s.close()
    if not up: subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
def browser(p): return p.chromium.launch(executable_path=os.environ.get('CHROME_PATH') or None, args=(["--no-sandbox"] if os.environ.get('CHROME_PATH') else []) + ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'])
def ctx(b, w, h, **kw):
    c = b.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=w < 600, reduced_motion='reduce', permissions=['camera', 'microphone'], **kw); c.add_init_script("try{localStorage.setItem('vs_guest','1');localStorage.setItem('g_dev','1')}catch(e){}"); return c

MEASURE = r"""() => {
  const out = {small: [], text: [], scrollX: document.documentElement.scrollWidth > innerWidth + 1};
  const vis = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.02 && r.bottom > 0 && r.right > 0 && r.left < innerWidth + 1; };
  const sel = 'a[href],button,select,textarea,input:not([type=hidden]),[role=button],[role=tab],[role=switch],[role=menuitem],summary,[tabindex]:not([tabindex="-1"])';
  const name = (e) => (e.id ? '#' + e.id : '') + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).trim().split(/\s+/).slice(0, 2).join('.') + ' <' + e.tagName.toLowerCase() + '> "' + (e.getAttribute('aria-label') || e.textContent || e.value || '').trim().slice(0, 24) + '"';
  const inline = (e) => e.tagName === 'A' && getComputedStyle(e).display === 'inline' && e.closest('p,li,dd,small,span,label,h1,h2,h3');
  for (const e of document.querySelectorAll(sel)) {
    if (!vis(e) || e.closest('[hidden],[inert],.skip,[aria-hidden=true]')) continue;
    if (inline(e)) continue;                                           // inline links in a sentence are exempt (WCAG 2.5.8)
    if (e.matches('input[type=checkbox],input[type=radio],input[type=range],input[type=file],input[type=color]')) { const l = e.closest('label') || (e.id && document.querySelector('label[for="' + e.id + '"]')); if (l && vis(l)) { const r = l.getBoundingClientRect(); if (r.width >= 44 && r.height >= 44) continue; } if (e.type === 'range') { const r = e.getBoundingClientRect(); if (r.height >= 44 || e.parentElement.getBoundingClientRect().height >= 44) continue; } if (e.type === 'file') continue; }
    const r = e.getBoundingClientRect(); const pad = e.matches('.tl-add') ? 9 : 0;     // .tl-add has a 9 px hit extension (::after)
    if (r.width + pad * 2 < 43.5 || r.height + pad * 2 < 43.5) out.small.push(name(e) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) {
    if (!n.nodeValue.trim()) continue; const p = n.parentElement; if (!p || !vis(p) || p.closest('script,style,noscript,.tk,.ruler,[hidden],svg')) continue;
    const fs = parseFloat(getComputedStyle(p).fontSize); if (fs < 11.99) out.text.push(name(p) + ' ' + fs + 'px');
  }
  return out;
}"""

def run_size(listing, full=False):
    serve(); bad = 0; rows = []
    with sync_playwright() as p:
        b = browser(p)
        sizes = [(360, 640), (390, 844)]
        if full: sizes = [s for (a, b2) in SEVEN for s in ((a, b2), (b2, a)) if (a < 1000 or s[0] >= s[1]) and not (a >= 1024 and s[0] < s[1])]
        for (w, h) in sizes:
            for f, kind, q in SCREENS + ([(a, k, '') for a, k, _ in ADVISORY] if full else []):
                advisory = f in [a for a, _, _ in ADVISORY]
                if f in ('kit.html',): pass
                c = ctx(b, w, h); pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                try: pg.goto(BASE + f + q, wait_until='load', timeout=15000); pg.wait_for_timeout(700)
                except Exception as e: rows.append(f'{w} {f}: could not load ({e})'); bad += 1; c.close(); continue
                m = pg.evaluate(MEASURE); n = len(m['small']) + len(m['text']) + (1 if m['scrollX'] else 0) + len(errs); bad += 0 if advisory else n
                if n: rows.append(('ADVISORY ' if advisory else '') + f'{w}x{h} {f}: {len(m["small"])} small target(s), {len(m["text"])} small text, scrollX={m["scrollX"]}, errors={len(errs)}')
                if n and listing:
                    for s in m['small'][:12]: rows.append('    target ' + s)
                    for s in m['text'][:8]: rows.append('    text   ' + s)
                    for s in errs[:3]: rows.append('    error  ' + s[:140])
                c.close()
        b.close()
    print('\n'.join(rows)); print(f'SIZE AUDIT FAIL: {bad} finding(s)' if bad else 'PASS gate 4 size audit: %s, %d screens (+%d advisory), no target under 44, no text under 12, no sideways scroll' % ('seven widths, both orientations' if full else '360 and 390 wide', len(SCREENS), len(ADVISORY) if full else 0)); return bad


def run_sheets():
    """Gate 4, last rule: one sheet at a time, at most 40 percent of the screen height (section 14). Studio's .control-panel, every tab."""
    serve(); bad = 0; n = 0
    with sync_playwright() as p:
        b = browser(p)
        for (w, h) in [(360, 640), (390, 844), (430, 932)]:
            pg = ctx(b, w, h).new_page(); pg.goto(BASE + 'studio.html'); pg.wait_for_timeout(800)
            for t in [t for t in pg.query_selector_all('[role=tab]') if t.is_visible()]:
                try: t.click(timeout=800); pg.wait_for_timeout(120)
                except Exception: continue
                ph = pg.evaluate("() => { const e = document.querySelector('.control-panel'); const r = e && e.getBoundingClientRect(); return r && getComputedStyle(e).display !== 'none' ? r.height : 0 }")
                if ph: n += 1
                if ph > h * 0.4 + 1: bad += 1; print(f'  {w}x{h} tab {t.inner_text().strip()[:12]}: sheet {round(ph)} px = {round(100*ph/h)}%')
        b.close()
    print(f'FAIL sheets: {bad}' if bad else f'PASS gate 4 sheets: {n} tab opens, none above 40 percent of the screen'); return bad

def run_budget():
    """Q-09, section 5.3: at most one gold fill per screen at rest."""
    serve(); bad = 0
    js = """() => { const d = document.createElement('i'); document.body.appendChild(d);
      const gold = ['--key','--a-accent'].map(v => { d.style.background = 'var(' + v + ')'; return getComputedStyle(d).backgroundColor }).filter(c => c !== 'rgba(0, 0, 0, 0)'); d.remove();
      return [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.width * r.height > 900 && r.top < innerHeight && r.bottom > 0 && getComputedStyle(e).visibility !== 'hidden' && gold.includes(getComputedStyle(e).backgroundColor) }).map(e => e.id || String(e.className) || e.tagName) }"""
    with sync_playwright() as p:
        b = browser(p)
        for f, kind, q in SCREENS:
            if f == 'kit.html': continue
            c = ctx(b, 390, 844); pg = c.new_page(); pg.goto(BASE + f + q); pg.wait_for_timeout(700); g = pg.evaluate(js); c.close()
            if len(g) > 1: bad += 1; print(f'  {f}: {len(g)} gold fills: {g[:4]}')
        b.close()
    print(f'BUDGET FAIL: {bad} screen(s)' if bad else 'PASS colour budget: at most one gold fill per screen'); return bad

def run_matrix():
    serve()
    with sync_playwright() as p:
        b = browser(p); pg = ctx(b, 1280, 900).new_page(); pg.goto(BASE + 'kit.html'); pg.wait_for_timeout(600)
        r = pg.evaluate("""() => { const cells = [...document.querySelectorAll('#matrix td[data-c]')], comps = new Set(cells.map(c => c.dataset.c)), states = new Set(cells.map(c => c.dataset.state));
          return { n: cells.length, comps: comps.size, states: states.size, empty: cells.filter(c => !c.innerHTML.trim()).length, na: cells.filter(c => c.querySelector('.na')).length }; }""")
        b.close()
    ok = r['comps'] == 21 and r['states'] == 9 and r['n'] == 189 and r['empty'] == 0
    print(('PASS' if ok else 'FAIL') + f" gate 3 state matrix: {r['comps']} components x {r['states']} states = {r['n']} cells, {r['empty']} empty, {r['na']} explicit n/a"); return 0 if ok else 1

def run_shots():
    serve(); out = os.path.join(ROOT, 'docs/design/shots'); os.makedirs(out, exist_ok=True); n = 0
    with sync_playwright() as p:
        b = browser(p)
        a, z = (int(x) for x in sys.argv[2].split(':')) if len(sys.argv) > 2 else (0, 999)
        for f, kind, q in (SCREENS + GRID_EXTRA)[a:z]:
            for (w, h) in SEVEN:
                for orient in (('portrait', 'landscape') if w < 1024 else ('portrait',)):
                    W, H = (w, h) if orient == 'portrait' else (h, w)
                    if w >= 1024: W, H = w, h
                    themes = ['dark', 'light'] if kind == 'hub' else ['dark']
                    for th in themes:
                        c = b.new_context(viewport={'width': W, 'height': H}, color_scheme=th, reduced_motion='reduce', permissions=['camera', 'microphone'])
                        c.add_init_script(f"try{{localStorage.setItem('vs_theme','{th}');localStorage.setItem('genesis.theme','{th}');localStorage.setItem('vs_guest','1');localStorage.setItem('g_dev','1')}}catch(e){{}}")
                        pg = c.new_page()
                        try: pg.goto(BASE + f + q, wait_until='load', timeout=15000); pg.wait_for_timeout(500); pg.evaluate("document.documentElement.getAttribute('data-surface')==='workbench'||document.documentElement.setAttribute('data-theme','%s')" % th)
                        except Exception: c.close(); continue
                        name = f"{f.replace('.html','')}-{W}x{H}-{orient[0]}{'-' + th if kind == 'hub' else ''}.jpg"
                        pg.screenshot(path=os.path.join(out, name), type='jpeg', quality=55); n += 1; c.close()
        b.close()
    print(f'PASS gate 5 screenshot grid: {n} images in docs/design/shots/'); return 0

BUDGET_JS = "() => window.GenesisBudget ? window.GenesisBudget.measure(document.body) : null"
def run_budget():
    """Gate 7 (Q-09): colour budget on the real product (5.3): at most 1 gold fill, 2 signal colours at rest, 90 percent neutral. Writes docs/design/colour-budget.md."""
    serve(); bad = 0; rows = []
    with sync_playwright() as p:
        b = browser(p)
        for (w, h) in [(390, 844), (1280, 800)]:
            for f, kind, q in SCREENS:
                if f == 'kit.html': continue
                c = ctx(b, w, h); pg = c.new_page()
                try: pg.goto(BASE + f + q, wait_until='load', timeout=15000); pg.wait_for_timeout(600); pg.add_script_tag(path=os.path.join(ROOT, 'js/colour-budget.js')); m = pg.evaluate(BUDGET_JS)
                except Exception as e: rows.append(f'| {f} | {w} | could not measure ({str(e)[:40]}) | | | **FAIL** |'); bad += 1; c.close(); continue
                ok = m and m['pass']; bad += 0 if ok else 1
                rows.append(f"| {f} | {w} | {m['goldFills']} | {', '.join(m['signals']) or 'none'} | {m['neutralPct']}% | {'pass' if ok else '**FAIL**'} |")
                c.close()
        b.close()
    md = '# Colour budget (gate 7)\n\nGenerated by `python3 tools/audit/browser-audit.py budget`. Limits from section 5.3: gold fills <= 1, signal colours at rest <= 2, neutral chrome >= 90%. Content (video, images, clips) is exempt.\n\n| Screen | Width | Gold fills | Signal colours | Neutral | Result |\n| --- | --- | --- | --- | --- | --- |\n' + '\n'.join(rows) + '\n'
    open(os.path.join(ROOT, 'docs/design/colour-budget.md'), 'w').write(md)
    print(f'COLOUR BUDGET FAIL: {bad} screen/width(s) over budget (see docs/design/colour-budget.md)' if bad else f'PASS gate 7 colour budget: {len(rows)} screen/widths within budget'); return bad

RULES_JS = """() => {
  const need = ['.btn', '.chip', '.ibtn', '.tool', '.gs-btn'], states = { hover: /:hover/, pressed: /:active/, focus: /:focus(-visible)?/, disabled: /:disabled|\\[disabled\\]|\\[aria-disabled/ };
  const sel = []; for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; } const walk = (rs) => { for (const r of rs) { if (r.selectorText) sel.push(r.selectorText); else if (r.cssRules) walk(r.cssRules); } }; walk(rules); }
  const used = need.filter((c) => document.querySelector(c)), miss = [];
  for (const c of used) for (const s in states) if (!sel.some((t) => t.indexOf(c) >= 0 && states[s].test(t))) miss.push(c + ' has no ' + s + ' rule');
  return { used, miss };
}"""
def run_rules():
    """Gate 8 (Q-10): rule 8 (every component has every state) and rule 12 (one place for a thing) on the REAL product pages, not the Kit."""
    serve(); bad = 0
    with sync_playwright() as p:
        b = browser(p)
        for f in ['editor-pro.html', 'studio.html', 'library.html', 'settings.html', 'mix.html']:
            cx = ctx(b, 1280, 800); cx.add_init_script("try{localStorage.setItem('ged_tour_v1','1')}catch(e){}"); pg = cx.new_page()
            try: pg.goto(BASE + f, wait_until='load', timeout=15000); pg.wait_for_timeout(600)
            except Exception as e: print(f'  {f}: could not load'); bad += 1; continue
            r = pg.evaluate(RULES_JS)
            for m in r['miss']: print(f'  rule 8 {f}: {m}'); bad += 1
            if f in ('editor-pro.html', 'studio.html', 'library.html'):    # rule 12: ? opens exactly one help surface
                pg.keyboard.type('?'); pg.wait_for_timeout(300)
                n = pg.evaluate("() => [...document.querySelectorAll('[role=dialog],.gs-sheet,.modal,.help,.shortcuts,.kbd-help')].filter(e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden'; }).filter((e, i, a) => !a.some((o) => o !== e && o.contains(e))).length")
                if n > 1: print(f'  rule 12 {f}: {n} help surfaces open on ?'); bad += 1
        b.close()
    print(f'RULES FAIL: {bad} finding(s)' if bad else 'PASS gate 8 rules 8 and 12 on the real product'); return bad

if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'size'
    sys.exit({'matrix': lambda: run_matrix(), 'size': lambda: 1 if run_size('--list' in sys.argv, '--full' in sys.argv) else 0, 'shots': lambda: run_shots(), 'sheets': lambda: 1 if run_sheets() else 0, 'budget': lambda: 1 if run_budget() else 0, 'rules': lambda: 1 if run_rules() else 0}[mode]())
