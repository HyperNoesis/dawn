/**
 * Command bus and patch history (Master Plan, Part 5 section 5).
 *
 *   const bus = createBus({ state: projectV4, commands: timelineCommands });
 *   bus.dispatch({ type: 'clip.split', itemId, at, newId })   // -> { ok, label, patches }
 *   bus.undo(); bus.redo(); bus.history();
 *
 * Every edit is a command. The UI, keyboard shortcuts, the assistant and macros use this one door.
 * Handlers are deterministic: ids and times come in the command, never from Math.random or Date.
 * History stores patches, not snapshots. Repeated commands with the same `coalesce` key inside the
 * coalesce window (a drag, a slider) become one undo step. Every applied change is appended to a journal
 * so a crashed tab can be replayed from the last checkpoint.
 */
import { produce, applyPatches, cloneValue } from './patch.js';

export class CommandError extends Error {
  constructor(code, message) { super(message); this.name = 'CommandError'; this.code = code; }
}

/** Journal that lives in memory. The browser build swaps in an IndexedDB one with the same three methods. */
export function createMemoryJournal() {
  let snapshot = null, entries = [];
  return {
    checkpoint(state) { snapshot = cloneValue(state); entries = []; },
    append(entry) { entries.push(entry); },
    read() { return { snapshot: snapshot && cloneValue(snapshot), entries: entries.slice() }; }
  };
}

/** Rebuild the state after a crash: last checkpoint plus every journaled change, in order. */
export function recover({ snapshot, entries }) {
  if (!snapshot) throw new Error('journal has no checkpoint');
  const state = cloneValue(snapshot);
  for (const e of entries) applyPatches(state, e.patches);
  return state;
}

export function createBus({ state, commands = {}, journal = null, historyLimit = 500, coalesceMs = 1000, now = () => Date.now() }) {
  const handlers = Object.assign({}, commands);
  const undoStack = [], redoStack = [], subs = new Set();
  let seq = 0, lastCoalesce = null;
  if (journal) journal.checkpoint(state);

  const log = (kind, label, patches) => { if (!journal || !patches.length) return; try { journal.append({ seq: ++seq, kind, label, patches }); } catch (_) { /* the journal must never break editing */ } };
  const emit = (ev) => subs.forEach((fn) => { try { fn(ev); } catch (_) { /* a bad subscriber must not break the bus */ } });

  function dispatch(cmd) {
    const h = cmd && handlers[cmd.type];
    if (!h) return { ok: false, error: { code: 'UNKNOWN_COMMAND', message: 'No command named ' + (cmd && cmd.type) } };
    let out;
    try { out = produce(state, (draft) => h(draft, cmd)); }
    catch (e) {
      if (e instanceof CommandError) return { ok: false, error: { code: e.code, message: e.message } };
      throw e;
    }
    const { patches, inverse, result } = out;
    const label = (typeof result === 'string' && result) || (result && result.label) || cmd.label || cmd.type;
    if (!patches.length) return { ok: true, label, patches: [], noop: true };

    const top = undoStack[undoStack.length - 1], t = now();
    if (cmd.coalesce && top && top.coalesce === cmd.coalesce && lastCoalesce === cmd.coalesce && t - top.t <= coalesceMs) {
      top.patches = top.patches.concat(patches); top.inverse = inverse.concat(top.inverse); top.t = t;
    } else {
      undoStack.push({ label, patches, inverse, coalesce: cmd.coalesce || null, t });
      if (undoStack.length > historyLimit) undoStack.shift();
    }
    lastCoalesce = cmd.coalesce || null;
    redoStack.length = 0;
    log('dispatch', label, patches);
    emit({ source: 'dispatch', label, patches });
    return { ok: true, label, patches };
  }

  function undo() {
    const e = undoStack.pop(); if (!e) return null;
    applyPatches(state, e.inverse); redoStack.push(e); lastCoalesce = null;
    log('undo', e.label, e.inverse); emit({ source: 'undo', label: e.label, patches: e.inverse });
    return e.label;
  }
  function redo() {
    const e = redoStack.pop(); if (!e) return null;
    applyPatches(state, e.patches); undoStack.push(e); lastCoalesce = null;
    log('redo', e.label, e.patches); emit({ source: 'redo', label: e.label, patches: e.patches });
    return e.label;
  }

  return {
    state,
    dispatch, undo, redo,
    register(type, handler) { handlers[type] = handler; },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    /** Break coalescing, e.g. when the pointer is released. */
    endCoalesce() { lastCoalesce = null; },
    /** For a visible history list: oldest first. `current` marks where you are. */
    history() { return undoStack.map((e, i) => ({ index: i, label: e.label, current: i === undoStack.length - 1 })).concat(redoStack.slice().reverse().map((e, i) => ({ index: undoStack.length + i, label: e.label, current: false, undone: true }))); },
    /** Save point: the journal restarts from the current state. */
    checkpoint() { if (journal) journal.checkpoint(state); seq = 0; },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }
  };
}
