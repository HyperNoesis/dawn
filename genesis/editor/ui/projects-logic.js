// Pure project-list rules (Node-tested).
export const KEEP_DAYS = 30;
export const daysLeft = (trashed, now) => Math.max(0, Math.ceil(KEEP_DAYS - (now - trashed) / 864e5));
// Media ids of `gone` that no other project uses.
export const orphans = (gone, others) => {
  const used = new Set(others.flatMap(p => Object.keys(p?.assets || {})));
  return Object.keys(gone?.assets || {}).filter(id => !used.has(id));
};
