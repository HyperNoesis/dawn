/* Genesis AI on Studio and Library: the same assistant and gateway as the rest of the app. In Studio it can write the teleprompter script. */
(function () {
  'use strict';
  const d = document, script = d.getElementById('prompterScript');
  const el = (tag, css, text) => { const e = d.createElement(tag); if (css) e.style.cssText = css; if (text) e.textContent = text; return e; };
  const btn = (text, fn, css) => { const b = el('button', 'min-height:44px;padding:0 14px;border-radius:12px;border:1px solid #c9a54c;background:#fff;color:#1b1b1f;font:600 14px system-ui;' + (css || ''), text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const load = (src) => new Promise((ok, no) => { const s = el('script'); s.src = src; s.onload = ok; s.onerror = no; d.head.append(s); });
  const dlg = el('dialog', 'width:min(92vw,420px);max-height:80vh;border:0;border-radius:18px;padding:16px;background:#fff;color:#1b1b1f;font:15px system-ui');
  const input = el('textarea', 'box-sizing:border-box;width:100%;margin:10px 0;padding:10px;border-radius:12px;border:1px solid #ccc;font:inherit');
  input.rows = 3; input.maxLength = 1500; input.placeholder = script ? 'What is your video about?' : 'Ask Genesis anything';
  input.setAttribute('aria-label', 'Message for Genesis AI');
  const out = el('div', 'white-space:pre-wrap;overflow:auto;max-height:36vh;margin-top:10px'); out.setAttribute('role', 'status');
  let busy = false;
  async function ask() {
    const q = input.value.trim(); if (!q || busy) return; busy = true; out.textContent = 'Thinking…';
    try {
      if (!window.GenesisAI) await load('js/services/genesis-ai.js');
      const r = await window.GenesisAI.complete({ task: 'app-assist', prompt: q, system: script
        ? 'You are Genesis AI in the recording Studio. Write only the spoken script the person asks for, ready for a teleprompter: plain short sentences, no headings or stage directions, under 180 words unless they ask for longer.'
        : 'You are Genesis AI in the Genesis Library, where recordings are kept. Help with titles, captions, ideas and using the app. Do not claim you can see their videos or invent features. Under 120 words.' });
      out.textContent = r.text;
      if (script) out.append(el('br'), btn('Use in teleprompter', () => { script.value = r.text; script.dispatchEvent(new Event('input', { bubbles: true })); dlg.close(); }));
    } catch (e) { out.textContent = (e && e.message) || 'AI is not available right now.'; }
    busy = false;
  }
  dlg.append(el('strong', '', 'Genesis AI'), input, btn(script ? 'Write my script' : 'Ask', ask, 'background:#c9a54c;margin-right:8px'), btn('Close', () => dlg.close()), out, el('p', 'font-size:12px;opacity:.7;margin:10px 0 0', 'Your text is sent to an AI service. Do not include private details.'));
  const open = btn('✦ AI', () => dlg.showModal(), 'position:fixed;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:40;box-shadow:0 4px 14px #0003');
  open.setAttribute('aria-label', 'Genesis AI');
  d.body.append(open, dlg);
})();
