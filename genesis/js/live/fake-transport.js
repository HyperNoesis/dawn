/* An in-memory room for unit tests: bytes go to the others, or only to the ids named. */
'use strict';
module.exports = function fakeRoom() {
  const peers = new Map();
  return {
    join(id, name, role) {
      const p = { id, name, role, handlers: [], on(fn) { p.handlers.push(fn); }, leave() { peers.delete(id); },
        send(bytes, to) { for (const [other, q] of peers) if (other !== id && (!to || to.includes(other))) q.handlers.forEach((fn) => fn(bytes, { id, name, role })); } };
      peers.set(id, p); return p;
    },
  };
};
