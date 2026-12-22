-- Genesis: The District — Creator Course Versions (Later Phase / Creator Beta)
-- Aligns with Architecture Spec Section 12.2, 12.6, and 13

BEGIN;

CREATE TABLE IF NOT EXISTS public.game_map_versions (
  map_id text NOT NULL,
  version integer NOT NULL CHECK (version >= 1),
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 60),
  manifest_json jsonb NOT NULL,
  checksum text NOT NULL,
  rules_version text NOT NULL DEFAULT '1.0.0',
  moderation_status text NOT NULL DEFAULT 'draft'
    CHECK (moderation_status IN ('official', 'draft', 'validated', 'pending_review', 'approved', 'rejected')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (map_id, version)
);

CREATE INDEX IF NOT EXISTS idx_game_map_versions_approved
  ON public.game_map_versions (moderation_status, published_at DESC)
  WHERE moderation_status IN ('official', 'approved');

ALTER TABLE public.game_map_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "game_map_versions_read_public_or_own"
  ON public.game_map_versions FOR SELECT TO authenticated
  USING (moderation_status IN ('official', 'approved') OR auth.uid() = owner_id);

CREATE POLICY "game_map_versions_insert_draft_own"
  ON public.game_map_versions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = owner_id AND moderation_status = 'draft');

CREATE POLICY "game_map_versions_update_draft_own"
  ON public.game_map_versions FOR UPDATE TO authenticated
  USING (auth.uid() = owner_id AND moderation_status = 'draft')
  WITH CHECK (auth.uid() = owner_id AND moderation_status = 'draft');

-- Published versions (official / approved / validated) are immutable.
-- Server service role validates reachability and checksum before setting validated/approved.

COMMIT;
