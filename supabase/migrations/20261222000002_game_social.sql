-- Genesis: The District — Social, Invites & Moderation Tables (Additive Migration)
-- Aligns with Architecture Spec Section 12.2–12.6 and Section 15 (Trust & Safety)

BEGIN;

CREATE TABLE IF NOT EXISTS public.game_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  room_code text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('rift_run_private', 'rift_run_public')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sender_id <> recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_game_invites_recipient_active
  ON public.game_invites (recipient_id, status, expires_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_game_invites_active_pair
  ON public.game_invites (sender_id, recipient_id, room_code)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.game_blocks (
  blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

CREATE TABLE IF NOT EXISTS public.game_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  map_id text,
  match_id text,
  reason text NOT NULL CHECK (reason IN ('griefing', 'exploiting', 'inappropriate_name', 'harassment', 'course_exploit')),
  detail_code text NOT NULL DEFAULT 'unspecified',
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_reports_status
  ON public.game_reports (status, created_at DESC);

ALTER TABLE public.game_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "game_invites_select_participants"
  ON public.game_invites FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

CREATE POLICY "game_blocks_manage_own"
  ON public.game_blocks FOR ALL TO authenticated
  USING (auth.uid() = blocker_id)
  WITH CHECK (auth.uid() = blocker_id);

CREATE POLICY "game_reports_insert_own"
  ON public.game_reports FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reporter_id);

-- Only moderation staff / service role may SELECT or UPDATE public.game_reports.
-- Invites are inserted/accepted through the authoritative game server after verifying
-- an accepted Genesis friendship (e.g. existing friend_list() RPC).

COMMIT;
