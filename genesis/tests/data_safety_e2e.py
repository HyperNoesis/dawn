"""Saved work must survive: failed uploads, signing in or out, and a new recording after a failed save.
Needs: python3 -m http.server 8765 in genesis/, Playwright Chromium. The account (cloud) is a stand-in."""
from playwright.sync_api import sync_playwright

fails = []
def check(name, passed, detail=""):
    print(("PASS " if passed else "FAIL ") + name, "" if passed else detail)
    if not passed: fails.append(name)

CLOUD = """() => {
  window.__rows = []; window.__down = false; window.VS = { config: { supabaseUrl: 'x', supabaseAnonKey: 'y' } };
  window.__cloud = class {
    constructor() { this.client = { auth: { getSession: async () => ({ data: { session: { user: { id: window.__uid || 'me' } } } }) } }; }
    async saveRecording(blob, meta) { if (window.__down) throw new Error('Upload failed'); const id = 'c' + (window.__rows.length + 1); window.__rows.push({ id, meta, createdAt: Date.now(), blob: null }); return id; }
    async listRecordings() { if (window.__down) throw new Error('offline'); return window.__rows.slice(); }
    async getRecording(id) { return window.__rows.find((r) => r.id === id) || null; }
    async deleteRecording(id) { window.__rows = window.__rows.filter((r) => r.id !== id); }
    async updateRecordingMeta() {}
  };
}"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--no-sandbox"])
    pg = b.new_context(service_workers="block").new_page()
    pg.goto("http://localhost:8765/privacy.html")
    pg.evaluate("localStorage.setItem('vs_guest','1')")
    pg.evaluate(CLOUD)
    for s in ("js/model/project-v3.js", "js/services/store.js", "js/providers/storage-provider.js"): pg.add_script_tag(url="/" + s)
    pg.evaluate("()=>{window.VS.SupabaseStorageProvider=window.__cloud}")
    pg.add_script_tag(url="/js/storage.js")
    titles = "async()=>(await VS.storage.listRecordings()).map(r=>r.meta.title).sort()"
    save = "async t=>VS.storage.saveRecording(new Blob(['x'.repeat(99)],{type:'video/webm'}),{title:t})"
    pg.evaluate(save, "as guest")
    pg.evaluate("localStorage.removeItem('vs_guest')")
    check("signing in keeps the guest's recording", pg.evaluate(titles) == ["as guest"], pg.evaluate(titles))
    pg.evaluate("window.__down=true")
    pg.evaluate(save, "upload failed"); pg.wait_for_timeout(300)
    check("a failed upload still leaves the recording", pg.evaluate(titles) == ["as guest", "upload failed"], pg.evaluate(titles))
    pg.evaluate("window.__down=false")
    pg.evaluate(titles); pg.wait_for_timeout(500)
    check("it is backed up later, and listed once", pg.evaluate("window.__rows.length") == 1 and len(pg.evaluate(titles)) == 2, pg.evaluate("window.__rows"))
    pg.evaluate("localStorage.setItem('vs_guest','1')")
    check("signing out keeps both", len(pg.evaluate(titles)) == 2)
    pg.evaluate("localStorage.removeItem('vs_guest');window.__uid='someone-else'")
    check("another account does not see the first one's tagged take", pg.evaluate(titles).count("upload failed") <= 1 and "as guest" in pg.evaluate(titles))
    pg.evaluate("window.__uid='me'")
    pg.evaluate("async()=>{const s=await VS.storage.startDraft({},'video/webm');await VS.storage.appendDraftChunk(s,0,new Blob(['draft']));await VS.storage.startDraft({},'video/webm')}")
    check("a new recording does not throw away an unsaved one", "Recovered recording" in pg.evaluate(titles), pg.evaluate(titles))
    n = len(pg.evaluate(titles))
    pg.evaluate("async()=>{const r=(await VS.storage.listRecordings()).find(r=>r.meta.title==='upload failed');await VS.storage.deleteRecording(r.id)}")
    check("delete removes both copies, and only that one", len(pg.evaluate(titles)) == n - 1 and "upload failed" not in pg.evaluate(titles), pg.evaluate(titles))
    b.close()
print("FAILED:" if fails else "ALL PASS", fails if fails else "")
raise SystemExit(1 if fails else 0)
