"""Live browser smoke test for ccMixter API and downloadable audio CORS.
Requires the editor static server on localhost:8765 and Playwright Chromium."""
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--no-sandbox"])
    page = browser.new_page()
    page.goto("http://127.0.0.1:8765/editor-pro.html", wait_until="domcontentloaded")
    page.wait_for_function("() => !!window.EdMusicLogic", timeout=15000)
    result = page.evaluate("""async () => {
      const L = window.EdMusicLogic;
      const response = await fetch(L.queryUrl('', '', 0, 5), {
        method: 'GET', mode: 'cors', credentials: 'omit',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('ccMixter API HTTP ' + response.status);
      const payload = await response.json();
      const raw = L.nestedRows(payload);
      const tracks = raw.map(row => L.fromCcMixter(row, true)).filter(Boolean);
      const track = tracks.find(item => L.exportEligibility(item).allowed && item.downloadUrl);
      if (!track) {
        const sample = raw[0] ? Object.keys(raw[0]).join(', ') : 'no result rows';
        throw new Error('No downloadable CC BY track returned. API keys: ' + sample);
      }
      const audioResponse = await fetch(track.downloadUrl, {
        method: 'GET', mode: 'cors', credentials: 'omit',
        headers: { Range: 'bytes=0-63' }
      });
      if (!audioResponse.ok && audioResponse.status !== 206) {
        throw new Error('ccMixter audio file HTTP ' + audioResponse.status);
      }
      const type = audioResponse.headers.get('content-type') || '';
      const reader = audioResponse.body && audioResponse.body.getReader
        ? audioResponse.body.getReader() : null;
      if (!reader) throw new Error('The ccMixter audio response has no readable body.');
      const first = await reader.read();
      await reader.cancel();
      if (!first.value || !first.value.length) throw new Error('The ccMixter audio response is empty.');
      return {
        title: track.title, artist: track.artist, license: track.licence,
        downloadHost: new URL(track.downloadUrl).host,
        apiStatus: response.status, audioStatus: audioResponse.status,
        audioType: type, firstBytes: first.value.length,
        apiTracks: tracks.length
      };
    }""")
    print("PASS live ccMixter API fetch in Chromium:", result["apiStatus"], "HTTP,", result["apiTracks"], "eligible tracks")
    print("PASS live ccMixter audio fetch in Chromium:", result["audioStatus"], result["audioType"], result["downloadHost"])
    print("LIVE TRACK:", result["title"], "—", result["artist"], "|", result["license"])
    browser.close()
