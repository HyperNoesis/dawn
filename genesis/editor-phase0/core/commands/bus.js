// @ts-check
/* Command bus: dispatch -> validate -> patches -> history -> journal -> subscribers. Pure, no DOM.
 * State is immutable; every change produces a new object sharing unchanged parts with the old one. */
import { diff, applyPatches } from './patch.js';
import { createHistory } from './history.js';
import { commands as DEFAULT_COMMANDS } from './commands.js';
import { CommandError } from '../timeline/ops.js';
import { validateV4 } from '../migrate/v4.js';

const deep = (o) => JSON.parse(JSON.stringify(o));
export function counterIds(start = 0) { let n = start; return (prefix = 'id') => `${prefix}_${(++n).toString(36)}`; }
export function randomIds() { return (prefix = 'id') => prefix + '_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3); }

/** @param {{project:any, commands?:any, ids?:(p?:string)=>string, journal?:any, now?:()=>number, validate?:boolean, historyLimit?:number, coalesceMs?:number, checkpointEvery?:number}} o */
export function createBus(o) {
  const cmds = o.commands || DEFAULT_COMMANDS, ids = o.ids || randomIds(), now = o.now || (() => Date.now());
  const validate = o.validate !== false, coalesceMs = o.coalesceMs ?? 800, every = o.checkpointEvery || 200;
  const hist = createHistory(o.historyLimit || 500), listeners = new Set(), journal = o.journal || null;
  let state = o.project, sinceCheckpoint = 0, replaying = false;
  if (journal && !o.resume) journal.start(state);
  const ctx = { id: ids };

  function commit(next, meta) {
    state = next; for (const l of listeners) l(state, meta);
    if (journal && !replaying && ++sinceCheckpoint >= every) { journal.checkpoint(state); sinceCheckpoint = 0; }
  }
  function run(list, label, key, ts) {
    const draft = deep(state);
    try { for (const c of list) { const def = cmds[c.type]; if (!def) throw new CommandError('Unknown command: ' + c.type, 'unknown'); def.apply(draft, c); } }
    catch (e) { if (e instanceof CommandError) return { ok: false, error: e.message, code: e.code }; throw e; }
    const { patches, inverse } = diff(state, draft);
    if (!patches.length) return { ok: true, label, noop: true, patches };
    const next = applyPatches(state, patches);
    if (validate) { const bad = validateV4(next); if (bad.length) return { ok: false, error: 'Edit would break the project: ' + bad[0], code: 'invalid' }; }
    next.updated = ts;
    const last = hist.peekUndo(), merge = key && last && last.key === key && ts - last.ts <= coalesceMs && !last.sealed;
    const entry = { label, patches, inverse, key, ts, before: merge ? last.before : state };
    if (merge) entry.merged = diff(last.before, next);
    hist.push(entry, coalesceMs);
    return { ok: true, label, patches, next };
  }
  function prep(c) { const def = cmds[c.type]; if (!def) throw new CommandError('Unknown command: ' + c.type, 'unknown'); return def.prepare ? def.prepare(c, ctx) : c; }

  const bus = {
    get state() { return state; },
    /** Dispatch one command. Returns {ok, label, ...} or {ok:false, error, code}; failures leave state untouched. */
    dispatch(cmd) {
      let c; try { c = prep(cmd); } catch (e) { if (e instanceof CommandError) return { ok: false, error: e.message, code: e.code }; throw e; }
      const def = cmds[c.type], ts = now(), key = def.coalesce ? def.coalesce(c) : null;
      const r = run([c], def.label, key, ts); if (!r.ok || r.noop) return r;
      if (journal && !replaying) journal.append({ k: 'cmd', cmd: c, ts });
      commit(r.next, { type: 'do', label: def.label }); return { ok: true, label: def.label };
    },
    /** Several commands as ONE undo step (e.g. "Remove silences"). All or nothing. */
    batch(label, list) {
      let cs; try { cs = list.map(prep); } catch (e) { if (e instanceof CommandError) return { ok: false, error: e.message, code: e.code }; throw e; }
      const ts = now(), r = run(cs, label, null, ts); if (!r.ok || r.noop) return r;
      if (journal && !replaying) journal.append({ k: 'tx', cmds: cs, label, ts });
      commit(r.next, { type: 'do', label }); return { ok: true, label };
    },
    undo() { const e = hist.popUndo(); if (!e) return false; if (journal && !replaying) journal.append({ k: 'undo' }); commit(applyPatches(state, e.inverse), { type: 'undo', label: e.label }); return true; },
    redo() { const e = hist.popRedo(); if (!e) return false; if (journal && !replaying) journal.append({ k: 'redo' }); commit(applyPatches(state, e.patches), { type: 'redo', label: e.label }); return true; },
    /** Close the coalescing group (call on pointer-up / slider release). */
    seal() { hist.seal(); },
    canUndo: () => hist.canUndo(), canRedo: () => hist.canRedo(), history: () => hist.list(),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** Replace the project wholesale (open another project). Clears history. */
    load(project) { state = project; hist.clear(); if (journal) journal.start(state); for (const l of listeners) l(state, { type: 'load' }); },
    /** Mark a save point: compacts the journal. */
    saved() { if (journal) { journal.checkpoint(state); sinceCheckpoint = 0; } },
    _replay(entries) {
      replaying = true;
      try { for (const e of entries) {
        if (e.k === 'cmd') { const def = cmds[e.cmd.type], r = run([e.cmd], def.label, def.coalesce ? def.coalesce(e.cmd) : null, e.ts); if (r.ok && !r.noop) commit(r.next, { type: 'do', label: def.label }); }
        else if (e.k === 'tx') { const r = run(e.cmds, e.label, null, e.ts); if (r.ok && !r.noop) commit(r.next, { type: 'do', label: e.label }); }
        else if (e.k === 'undo') bus.undo(); else if (e.k === 'redo') bus.redo();
      } } finally { replaying = false; }
    }
  };
  return bus;
}

/** Rebuild a bus from a crash journal ({base, entries}). History is rebuilt too, so undo keeps working after recovery. */
export function recoverBus(data, opts) {
  if (!data || !data.base) return null;
  const bus = createBus({ ...opts, project: data.base, journal: opts && opts.journal, resume: true });
  bus._replay(data.entries || []);
  return bus;
}
