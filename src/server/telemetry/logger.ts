/**
 * Structured, privacy-minimized server event logger (PDF Section 17.4).
 * Never logs auth tokens, raw Authorization headers, or personal email addresses.
 */
export type TelemetryEvent =
  | 'redis_client_error' | 'redis_subscriber_error' | 'redis_connected'
  | 'redis_room_write_failed' | 'redis_room_remove_failed' | 'redis_presence_write_failed'
  | 'server_started'
  | 'room_created'
  | 'room_disposed'
  | 'queue_joined'
  | 'queue_cancelled'
  | 'match_started'
  | 'match_finished'
  | 'player_connected'
  | 'player_disconnected'
  | 'reconnect_succeeded'
  | 'reconnect_rejected'
  | 'tick_overrun'
  | 'invalid_input'
  | 'rate_limited'
  | 'result_persist_failed'
  | 'course_published'
  | 'coordinator_event'
  | 'redis_adapter_initialized';

export function logEvent(event: TelemetryEvent, meta: Record<string, string | number | boolean | null | undefined> = {}): void {
  if (process.env.GAME_QUIET_LOGS === '1') return;
  const entry = {
    ts: new Date().toISOString(),
    event,
    ...meta,
  };
  console.log(JSON.stringify(entry));
}
