"""W5: the Mix page builds its voice chain from the shared engine (GenesisAudio) and still measures loudness. Needs /tmp/media/a.webm and a server on :8765."""
import sys
from playwright.sync_api import sync_playwright
errs = []
def ok(c, m):
    print(("PASS " if c else "FAIL ") + m)
    if not c: errs.append("ASSERT " + m)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required"]); pg = b.new_page()
    pg.on("pageerror", lambda e: errs.append("PAGEERR " + str(e)))
    pg.goto("http://localhost:8765/mix.html?guest=1"); pg.wait_for_function("()=>window.GenesisAudio")
    pg.set_input_files("#add", "/tmp/media/a.webm"); pg.wait_for_function("()=>document.querySelectorAll('.lane').length===1", timeout=15000)
    pg.wait_for_function("()=>isFinite(parseFloat(document.getElementById('lm').dataset.v))", timeout=15000)
    v1 = float(pg.evaluate("()=>document.getElementById('lm').dataset.v")); ok(-60 < v1 < 0, "loudness reading with the shared chain: %.1f LUFS" % v1)
    pg.click("#match"); pg.wait_for_timeout(1500)
    v2 = float(pg.evaluate("()=>document.getElementById('lm').dataset.v")); ok(abs(v2 + 16) <= 1.0, "Match target lands within 1 LU of -16: %.1f" % v2)
    pg.click(".chain [data-c=comp]"); pg.wait_for_timeout(1500)
    v3 = float(pg.evaluate("()=>document.getElementById('lm').dataset.v")); ok(v3 != v2, "turning Compress off changes the measured loudness (%.1f -> %.1f)" % (v2, v3))
    b.close()
print("\n".join(errs) if errs else "ALL PASS"); sys.exit(1 if errs else 0)
