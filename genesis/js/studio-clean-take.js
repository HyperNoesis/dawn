/* Genesis Studio: keep the clean camera copy + scene recipe with each take (W4), without touching app.js.
   - Default for the "Keep clean camera copy" toggle: on, off on weak phones (4 GB or less / 4 cores or fewer) unless the person chose.
   - After a take is saved, the clean footage (the same untouched camera copy Studio already records for Enhance) is stored as its own
     asset (meta.cleanOf = the take, hidden from the Library) and the take gets meta.scene + meta.cleanId.
   It reads the clean footage through the getter Studio hands to VS.EnhanceUI.attach, so it never fails or delays a save. */
(function (root) {
  'use strict';
  const SR = root.GenesisSceneRecipe; if (!SR) return;
  const doc = root.document;
  function setupToggle() {
    const el = doc.getElementById('keepRawToggle'); if (!el) return;
    let pref = null; try { pref = root.localStorage.getItem('genesis.keepClean'); } catch (_) { pref = null; }
    const n = root.navigator, weak = (n.deviceMemory && n.deviceMemory <= 4) || (n.hardwareConcurrency && n.hardwareConcurrency <= 4);
    el.checked = pref === '1' ? true : pref === '0' ? false : !weak;
    el.addEventListener('change', () => { try { root.localStorage.setItem('genesis.keepClean', el.checked ? '1' : '0'); } catch (_) { /* ignore */ } });
    const lab = doc.querySelector('label[for="keepRawToggle"]');
    if (lab) { const t = Array.from(lab.childNodes).find((x) => x.nodeType === 3 && /Keep/.test(x.textContent)); if (t) t.textContent = ' Keep clean camera copy'; const p = lab.parentNode && lab.parentNode.querySelector('p.muted'); if (p) p.textContent = 'Also saves your untouched camera footage, so you can change the room later in the Editor and use Enhance quality. It uses more storage and a little more battery. Turn it off for long live sessions.'; }
  }
  function hook() {
    const E = root.VS && root.VS.EnhanceUI; if (!E || E.__cleanHook) return !!(E && E.__cleanHook);
    const orig = E.attach; E.__cleanHook = true;
    E.attach = function (item, getRaw) { try { if (item) item.__getRaw = getRaw; } catch (_) { /* ignore */ } return orig.apply(this, arguments); };   // remember the clean-footage getter for this take's card
    return true;
  }
  async function keepClean(d) {
    const st = root.VS && root.VS.storage, item = d && d.item; if (!st || !d.id || !item || typeof item.__getRaw !== 'function') return;
    try {
      const raw = await item.__getRaw(), blob = raw && raw.blob; if (!blob || !blob.size) return;
      const rec = await st.getRecording(d.id), m = (rec && rec.meta) || {};
      const recipe = SR.make({ environmentId: raw.envId || m.environment, aspect: m.aspect });
      const cleanId = await st.saveRecording(blob, SR.cleanMeta(d.id, recipe, { createdAt: m.createdAt, fps: raw.fps || m.fps, title: 'Clean camera' }));
      if (cleanId) await st.updateRecordingMeta(d.id, { scene: recipe, cleanId, cues: d.cues || [] });
    } catch (e) { try { console.warn('Genesis: clean camera copy not saved', e); } catch (_) { /* ignore */ } }
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', setupToggle); else setupToggle();
  let tries = 0; (function wait() { if (hook() || ++tries > 100) return; setTimeout(wait, 100); })();
  root.addEventListener('vs:recording-saved', (e) => { keepClean(e && e.detail); });
  root.GenesisCleanTake = { keepClean };
})(window);
