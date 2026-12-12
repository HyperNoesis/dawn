// @ts-check
/* B22: export reads ORIGINALS, never proxies. Preview may use a proxy. Pure. */
export class MissingOriginalError extends Error { constructor(assetId) { super('Original media is missing for ' + assetId + '. Relink it to export.'); this.name = 'MissingOriginalError'; this.assetId = assetId; } }
/** @param {'preview'|'export'|'thumbnail'} purpose @param {{original?:any, proxy?:any}} store entries by asset id: handle or null */
export function resolveSource(assetId, purpose, store) {
  const s = store[assetId] || {};
  if (purpose === 'export') { if (!s.original) throw new MissingOriginalError(assetId); return { handle: s.original, isProxy: false }; }
  if (s.proxy) return { handle: s.proxy, isProxy: true };
  if (s.original) return { handle: s.original, isProxy: false };
  throw new MissingOriginalError(assetId);
}
