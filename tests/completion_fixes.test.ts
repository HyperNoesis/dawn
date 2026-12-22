import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { JADE_SANCTUARY_V1 } from '../src/shared/courses/theUnknown';
import { FIRST_LIGHT_V1 } from '../src/shared/courses/firstLight';
import { createInitialMovementState, stepMovement, SANCTUARY_OPEN } from '../src/shared/movementCore';
import { DistrictStore } from '../src/server/persistence/districtStore';
import { GameRoom } from '../src/server/rooms/gameRoom';

const socket = {} as never;
const cosmetics = { accentColor: '#fff' } as never;
const frame = (seq: number, jumpPressed = false) => ({
  seq, clientTick: seq, moveX: 0, moveY: 0, cameraYaw: 0, jumpPressed, dashPressed: false, slidePressed: false,
});

function makeRoom() {
  const store = new DistrictStore(fs.mkdtempSync(path.join(os.tmpdir(), 'district-')));
  return new GameRoom({
    roomId: 'r1', mode: 'practice', manifest: FIRST_LIGHT_V1, capacity: 1, store,
    callbacks: { onDisposed: () => {}, onSend: () => {} },
  });
}

describe('completion pass regressions', () => {
  it('accepts a restarted input sequence after reconnect', () => {
    const room = makeRoom();
    room.addOrReconnectMember('u', 'U', cosmetics, socket);
    assert.equal(room.queueInput('u', frame(500)), true);
    room.addOrReconnectMember('u', 'U', cosmetics, socket);
    assert.equal(room.queueInput('u', frame(1)), true);
    room.dispose();
  });

  it('bounds the input backlog without losing a button press', () => {
    const room = makeRoom();
    const { member } = room.addOrReconnectMember('u', 'U', cosmetics, socket);
    room.queueInput('u', frame(1, true));
    for (let seq = 2; seq <= 12; seq++) room.queueInput('u', frame(seq));
    assert.ok(member.pendingInputs.length <= 3);
    assert.equal(member.pendingInputs[0].jumpPressed, true);
    room.dispose();
  });

  it('gives a rematch its own match id', () => {
    const room = makeRoom();
    room.addOrReconnectMember('u', 'U', cosmetics, socket);
    const first = room.matchId;
    room.phase = 'FINISHED';
    assert.equal(room.requestRematch('u').ok, true);
    assert.notEqual(room.matchId, first);
    room.dispose();
  });

  it('needs every relic before the sanctuary can be finished', () => {
    const m = JADE_SANCTUARY_V1;
    const fin = m.finishTrigger!.position;
    const state = createInitialMovementState({ x: fin.x, y: 2.9, z: fin.z });
    state.lastCheckpointOrder = m.checkpoints.length;
    const input = { seq: 1, moveX: 0, moveY: 0, cameraYaw: 0, jumpPressed: false, dashPressed: false };
    assert.equal(stepMovement(state, input, m, 1, 0, false, 1 / 30, new Set()).nextState.finished, false);
    assert.equal(stepMovement(state, input, m, 1, 0, false, 1 / 30, new Set([SANCTUARY_OPEN])).nextState.finished, true);
  });
});
