"""E2E smoke for the account/onboarding screens: Home first-run, Plans, Profile.
Run:  (cd genesis && python3 -m http.server 8765 &)  then  python3 tools/e2e/t_screens.py
Needs: python playwright + chromium. Forces local-account mode by blanking the Supabase keys at request time (config.js on disk is untouched). Exit code 1 on any failure."""
import os, sys, json
from playwright.sync_api import sync_playwright

BASE = os.environ.get('GENESIS_URL', 'http://localhost:8765')
fails = []
def check(name, cond, extra=''):
    print(('PASS ' if cond else 'FAIL ') + name + (('  ' + str(extra)) if (extra and not cond) else ''))
    if not cond: fails.append(name)

# config.js is served unchanged, plus test bank + WhatsApp so the pay flow can run.
CFG_PATCH = "\n;window.VS=window.VS||{};window.VS.config=Object.assign(window.VS.config||{},{supabaseUrl:'',supabaseAnonKey:'',bank:{bankName:'Test Bank',accountName:'Rejuvini Test',accountNumber:'0123456789'},business:Object.assign((window.VS.config||{}).business||{},{whatsapp:'2348012345678'})});"

def new_page(ctx, errors):
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'favicon' not in m.text and 'net::ERR' not in m.text and 'Failed to load resource' not in m.text else None)
    def cfg(route):
        r = route.fetch(); route.fulfill(response=r, body=r.text() + CFG_PATCH)
    pg.route('**/js/config.js', cfg)
    return pg

with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 800}, service_workers='block', permissions=['clipboard-read', 'clipboard-write'])
    ctx.add_init_script("""
      if (!localStorage.getItem('vs_users')) {
        localStorage.setItem('vs_users', JSON.stringify({'t@t.com':{name:'Ada Obi',password:'x'}}));
        localStorage.setItem('vs_session', JSON.stringify({email:'t@t.com'}));
      }""")
    errs = []
    ctx.route('https://wa.me/**', lambda r: r.fulfill(status=200, content_type='text/html', body='ok'))

    # ---------- Home first-run ----------
    pg = new_page(ctx, errs)
    pg.goto(BASE + '/home.html'); pg.wait_for_timeout(1500)
    check('first-run dialog opens for a new user', pg.locator('#frDlg[open]').count() == 1)
    check('step 1 shown', 'Step 1 of 3' in pg.inner_text('#frDlg'))
    pg.click('#frNext'); check('step 2 shown', 'Step 2 of 3' in pg.inner_text('#frDlg'))
    check('rooms offered (or Studio fallback)', pg.locator('.fr-room').count() >= 1 or 'inside Studio' in pg.inner_text('#frDlg'))
    pg.click('#frNext'); check('step 3 shown', 'Step 3 of 3' in pg.inner_text('#frDlg'))
    pg.click('#frBack'); pg.click('#frNext')
    with pg.expect_navigation():
        pg.click('#frGo')
    check('Start my first recording goes to studio with action=start', 'studio.html' in pg.url and 'action=start' in pg.url, pg.url)
    check('onboarded flag set', pg.evaluate("localStorage.getItem('g_onboarded')") == '1')
    pg.goto(BASE + '/home.html'); pg.wait_for_timeout(1200)
    check('dialog does not return after finishing', pg.locator('#frDlg').count() == 0)
    pg.close()

    ctx.add_init_script("")  # keep storage across pages (same context)

    # ---------- Plans ----------
    pg = new_page(ctx, errs)
    pg.goto(BASE + '/subscription.html'); pg.wait_for_timeout(1200)
    check('plans: two cards', pg.locator('.sub-card').count() == 2)
    check('plans: weekly price shown', '1,500' in pg.inner_text('#planGrid'))
    pg.click('#perMonth'); check('plans: monthly price shown', '4,500' in pg.inner_text('#planGrid'))
    check('plans: monthly saving note', 'saves you' in pg.inner_text('#planNote').lower())
    pg.click('button[data-plan="pro"]'); pg.wait_for_timeout(300)
    check('pay panel opens', pg.locator('#payPanel:not([hidden])').count() == 1)
    txt = pg.inner_text('#bankBox')
    check('bank details + GEN reference shown', '0123456789' in txt and 'GEN-' in txt, txt)
    ref = pg.locator('#bankBox .sub-row b').last.inner_text()
    with ctx.expect_page() as popup:
        pg.click('#paidBtn')
    wa = popup.value; wa.wait_for_load_state()
    check('I have paid opens WhatsApp with the reference', 'wa.me/2348012345678' in wa.url and ref in wa.url, wa.url)
    wa.close()
    sub = json.loads(pg.evaluate("localStorage.getItem('genesis.subscription.v1')"))
    check('pending request saved with same reference', sub['status'] == 'pending' and sub['ref'] == ref and sub['amount'] == 4500, sub)
    check('status banner shows waiting', 'Waiting for confirmation' in pg.inner_text('#subStatus'))
    pg.close()

    # ---------- Profile ----------
    pg = new_page(ctx, errs)
    pg.goto(BASE + '/profile.html'); pg.wait_for_timeout(1500)
    check('profile: name shown', pg.inner_text('#pfName').strip() == 'Ada Obi')
    check('profile: initials avatar', pg.inner_text('#pfAv').strip() == 'AO')
    check('profile: plan chip Pending after payment request', pg.inner_text('#pfPlanChip').strip() == 'Pending')
    check('profile: stats render 0 recordings', pg.locator('#pfStats .pf-stat b').first.inner_text().strip() == '0')
    check('profile: first-recording next step', 'first recording' in pg.inner_text('#pfNext').lower())
    # photo upload
    from PIL import Image
    Image.new('RGB', (600, 300), (200, 120, 40)).save('/tmp/av.png')
    pg.set_input_files('#pfFile', '/tmp/av.png'); pg.wait_for_timeout(500)
    check('profile: photo saved and shown', pg.locator('#pfAv img').count() == 1)
    check('profile: photo is small (<60KB)', len(pg.evaluate("localStorage.getItem('genesis.avatar.v1:t@t.com')") or '') < 60000)
    pg.click('#pfRemovePhoto'); check('profile: photo removed', pg.locator('#pfAv img').count() == 0)
    # edit name
    pg.click('#pfEditBtn'); pg.fill('#pfNameInput', 'Ada Okoro'); pg.click('#pfSave'); pg.wait_for_timeout(500)
    check('profile: name edit saved', pg.inner_text('#pfName').strip() == 'Ada Okoro')
    pg.reload(); pg.wait_for_timeout(1000)
    check('profile: name persists after reload', pg.inner_text('#pfName').strip() == 'Ada Okoro')
    pg.click('#pfEditBtn'); pg.fill('#pfNameInput', '   '); pg.click('#pfSave')
    check('profile: empty name rejected', 'cannot be empty' in pg.inner_text('#pfMsg'))
    # invite fallback (headless has no share sheet)
    pg.evaluate("Object.defineProperty(navigator,'share',{value:undefined,configurable:true})")
    pg.click('#pfInvite'); pg.wait_for_timeout(400)
    check('profile: invite copies a link', 'copied' in pg.inner_text('#pfInviteMsg').lower() or 'landing.html' in pg.inner_text('#pfInviteMsg'))
    # recordings stats with a real stored take
    pg.evaluate("""async()=>{ await window.VS.storage.saveRecording(new Blob([new Uint8Array(2*1048576)],{type:'video/webm'}),{title:'Test take'}); }""")
    pg.reload(); pg.wait_for_timeout(1200)
    check('profile: count becomes 1', pg.locator('#pfStats .pf-stat b').first.inner_text().strip() == '1')
    check('profile: recent list shows take', pg.locator('.pf-rec').count() == 1)
    check('profile: first-recording prompt gone', pg.locator('#pfNext[hidden]').count() == 1 or 'first recording' not in pg.inner_text('#pfNext').lower() or pg.inner_text('#pfNext').strip() != '' and 'plans' in pg.inner_text('#pfNext').lower())
    pg.close()

    # guest view
    g = b.new_context(viewport={'width': 390, 'height': 800}, service_workers='block')
    g.add_init_script("localStorage.setItem('vs_guest','1');")
    gp = new_page(g, [])
    gp.goto(BASE + '/profile.html'); gp.wait_for_timeout(1200)
    check('guest: profile opens (no redirect)', gp.url.endswith('profile.html'), gp.url)
    check('guest: create-account card shown, edit hidden', gp.locator('#pfGuest:not([hidden])').count() == 1 and gp.locator('#pfEditBtn[hidden]').count() == 1)
    gp.goto(BASE + '/subscription.html'); gp.wait_for_timeout(800)
    check('guest: plans page still opens', gp.locator('.sub-card').count() == 2)
    b.close()

    check('no console/page errors on these screens', not errs, errs[:5])

print('\nFAILED: ' + ', '.join(fails) if fails else '\nALL PASS')
sys.exit(1 if fails else 0)
