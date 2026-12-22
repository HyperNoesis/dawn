import type { ClientMessage, ServerMessage, WireInputFrame } from '../../shared/protocol';
import type { EmoteId, GameMode, PresetQuickMessageId } from '../../shared/types';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export class DistrictNetworkClient {
  private ws: WebSocket | null = null;
  private authToken: string | null = null;
  private roomSessionToken: string | null = null;
  private lastRoomId: string | null = null;
  private intentionalClose = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempt = 0;

  onStateChange?: (state: ConnectionState) => void;
  onMessage?: (msg: ServerMessage) => void;
  onPing?: (rttMs: number) => void;

  private getWsUrl(): string {
    const custom = import.meta.env.VITE_GAME_SERVER_URL?.trim();
    if (custom) {
      return custom.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws';
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws`;
  }

  setRoomSession(roomId: string | null, token: string | null): void {
    this.lastRoomId = roomId;
    this.roomSessionToken = token;
  }

  setAuthToken(authToken: string): void {
    this.authToken = authToken;
  }

  connect(authToken: string): void {
    this.authToken = authToken;
    this.intentionalClose = false;
    this.openSocket(false);
  }

  private openSocket(isReconnect: boolean): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.onStateChange?.(isReconnect ? 'reconnecting' : 'connecting');

    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectAttempt = 0;
        this.onStateChange?.('connected');
        if (this.authToken) {
          this.send({ type: 'auth.hello', token: this.authToken });
        }
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => {
          this.send({ type: 'ping', clientTime: performance.now() });
        }, 3000);
        this.send({ type: 'ping', clientTime: performance.now() });
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as ServerMessage;
          if (msg.type === 'pong') {
            const rtt = Math.max(1, Math.round(performance.now() - msg.clientTime));
            this.onPing?.(rtt);
            return;
          }
          if (msg.type === 'auth.ok' && this.lastRoomId && this.roomSessionToken && isReconnect) {
            // Attempt automatic room reconnect inside 20s server grace window
            this.send({
              type: 'player.reconnect',
              roomId: this.lastRoomId,
              sessionToken: this.roomSessionToken,
            });
          }
          this.onMessage?.(msg);
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (this.pingTimer) {
          clearInterval(this.pingTimer);
          this.pingTimer = null;
        }
        this.ws = null;
        if (this.intentionalClose) {
          this.onStateChange?.('disconnected');
          return;
        }
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        this.onStateChange?.('error');
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.intentionalClose || this.reconnectTimer) return;
    if (this.reconnectAttempt >= 6) {
      this.onStateChange?.('disconnected');
      return;
    }
    this.reconnectAttempt += 1;
    const delayMs = Math.min(4000, 500 * this.reconnectAttempt);
    this.onStateChange?.('reconnecting');
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket(true);
    }, delayMs);
  }

  send(msg: ClientMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  joinRoom(mode: GameMode, opts: { roomCode?: string; mapId?: string; mapVersion?: number; ghostRunId?: string } = {}): void {
    this.send({ type: 'room.join', mode, ...opts });
  }

  leaveRoom(): void {
    this.setRoomSession(null, null);
    this.send({ type: 'room.leave' });
  }

  sendInput(frame: WireInputFrame): void {
    this.send({ type: 'player.input', frame });
  }

  setReady(ready: boolean): void {
    this.send({ type: 'player.ready', ready });
  }

  sendEmote(emote: EmoteId): void {
    this.send({ type: 'player.emote', emote });
  }

  sendQuickMessage(messageId: PresetQuickMessageId): void {
    this.send({ type: 'player.quick_message', messageId });
  }

  queueRiftRun(mapId?: string): void {
    this.send({ type: 'match.queue', mode: 'rift_run_public', mapId });
  }

  queueMode(mode: 'rift_run_public' | 'circuit_race' | 'unknown_coop', mapId?: string): void {
    this.send({ type: 'match.queue', mode, mapId });
  }

  cancelQueue(): void {
    this.send({ type: 'match.cancel' });
  }

  createParty(): void {
    this.send({ type: 'party.create' });
  }

  leaveParty(): void {
    this.send({ type: 'party.leave' });
  }

  startPrivate(): void {
    this.send({ type: 'room.start_private' });
  }

  rematch(): void {
    this.send({ type: 'room.rematch' });
  }

  inviteFriend(recipientId: string, roomCode?: string): void {
    this.send({ type: 'party.invite', recipientId, roomCode });
  }

  acceptInvite(inviteId: string): void {
    this.send({ type: 'party.accept', inviteId });
  }

  declineInvite(inviteId: string): void {
    this.send({ type: 'party.decline', inviteId });
  }

  disconnect(): void {
    this.intentionalClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      this.ws.close(1000, 'Client exit');
      this.ws = null;
    }
    this.onStateChange?.('disconnected');
  }
}
