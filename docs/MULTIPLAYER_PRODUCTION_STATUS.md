# Multiplayer Production Status

## Working now
- The game server owns active rooms and simulates them authoritatively in one Node process.
- The client connects over WebSocket and supports actual concurrent clients; local automated test history covers join, matchmaking and reconnect flows.
- The Redis adapter can share expiring room-directory and presence metadata when configured.

## Not yet complete
1. **Room ownership and routing:** There is no cross-node WebSocket gateway or authoritative room-state migration. A room must remain on the one game-server process that owns it.
2. **Shared persistence:** Local JSON remains primary. Supabase REST mirrors selected writes, not the complete authoritative data model.
3. **Operational safety:** Live Redis/Supabase verification, lease fencing, node failure tests, WAN jitter/packet-loss tests and load testing remain outstanding.
4. **Cloud ghost storage:** A private bucket and its policies must be configured and exercised.

The supplied Render Blueprint intentionally creates one web service and a persistent disk. Keep one instance until the architecture above is implemented and tested. A Redis URL alone is not evidence of multi-node multiplayer.
