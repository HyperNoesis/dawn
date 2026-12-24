-- Genesis: The District — Core Game Tables (Additive Migration)
-- Aligns with Architecture Spec Section 12.2–12.4
-- Safe to run on a Genesis Supabase Postgres project; does NOT alter existing tables.

BEGIN;

CREATE TABLE IF NOT EXISTS public.game_player_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  avatar_id text NOT NULL DEFAULT 'runner_v1',
  display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 24),
  equipped_cosmetics jsonb NOT NULL DEFAULT '{}'::jsonb,
  xp integer NOT NULL DEFAULT 0 CHECK (xp >= 0),
  level integer NOT NULL DEFAULT 1 CHECK (level >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.game_player_stats (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  season_id text NOT NULL DEFAULT 'season_1',
  rating integer NOT NULL DEFAULT 1000 CHECK (rating >= 100),
  rating_deviation integer NOT NULL DEFAULT 180 CHECK (rating_deviation >= 50),
  provisional boolean NOT NULL DEFAULT true,
  matches_played integer NOT NULL DEFAULT 0 CHECK (matches_played >= 0),
  ranked_matches_played integer NOT NULL DEFAULT 0 CHECK (ranked_matches_played >= 0),
  wins integer NOT NULL DEFAULT 0 CHECK (wins >= 0),
  best_time_ms integer CHECK (best_time_ms IS NULL OR best_time_ms > 0),
  daily_completions integer NOT NULL DEFAULT 0 CHECK (daily_completions >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, season_id)
);

CREATE INDEX IF NOT EXISTS idx_game_player_stats_rating
  ON public.game_player_stats (season_id, rating DESC, wins DESC, user_id ASC);

CREATE TABLE IF NOT EXISTS public.game_match_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id text NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode text NOT NULL,
  map_id text NOT NULL,
  map_version integer NOT NULL CHECK (map_version >= 1),
  placement integer NOT NULL CHECK (placement >= 1),
  finish_ms integer CHECK (finish_ms IS NULL OR finish_ms > 0),
  status text NOT NULL CHECK (status IN ('finished', 'dnf', 'abandoned')),
  last_checkpoint_order integer NOT NULL DEFAULT 0,
  checkpoint_splits_ms jsonb NOT NULL DEFAULT '[]'::jsonb,
  rating_before integer NOT NULL DEFAULT 1000,
  rating_delta integer NOT NULL DEFAULT 0,
  xp_earned integer NOT NULL DEFAULT 0 CHECK (xp_earned >= 0),
  rules_version text NOT NULL DEFAULT '1.0.0',
  verified boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_game_match_user UNIQUE (match_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_game_match_results_course_time
  ON public.game_match_results (map_id, map_version, finish_ms ASC)
  WHERE status = 'finished' AND finish_ms IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_game_match_results_user_recent
  ON public.game_match_results (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.game_daily_challenges (
  challenge_id text PRIMARY KEY,
  date_key date NOT NULL UNIQUE,
  map_id text NOT NULL,
  map_version integer NOT NULL CHECK (map_version >= 1),
  seed bigint NOT NULL,
  rules_version text NOT NULL DEFAULT '1.0.0',
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS public.game_runs (
  run_id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  map_id text NOT NULL,
  map_version integer NOT NULL CHECK (map_version >= 1),
  duration_ms integer NOT NULL CHECK (duration_ms > 0),
  ghost_object_key text NOT NULL,
  checksum text NOT NULL,
  verification_status text NOT NULL DEFAULT 'verified' CHECK (verification_status IN ('verified', 'flagged', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_game_runs_lookup
  ON public.game_runs (map_id, map_version, duration_ms ASC, user_id);

CREATE TABLE IF NOT EXISTS public.game_cosmetics (
  cosmetic_id text PRIMARY KEY,
  name text NOT NULL,
  slot text NOT NULL CHECK (slot IN ('accentColor', 'visorStyle', 'packStyle', 'trailStyle', 'nameplateStyle')),
  asset_key text NOT NULL,
  rarity_label text NOT NULL,
  unlock_xp integer NOT NULL DEFAULT 0,
  enabled boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.game_inventory (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  cosmetic_id text NOT NULL REFERENCES public.game_cosmetics(cosmetic_id) ON DELETE RESTRICT,
  acquired_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL,
  source_id text,
  PRIMARY KEY (user_id, cosmetic_id)
);

-- Enable Row Level Security (RLS) on every exposed table
ALTER TABLE public.game_player_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_player_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_match_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_daily_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_cosmetics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_inventory ENABLE ROW LEVEL SECURITY;

-- Safe read policies; competitive writes are strictly server service-role only
CREATE POLICY "game_profiles_read_authenticated"
  ON public.game_player_profiles FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "game_stats_read_public_projection"
  ON public.game_player_stats FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "game_match_results_read_own"
  ON public.game_match_results FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "game_daily_read_all"
  ON public.game_daily_challenges FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "game_runs_read_verified"
  ON public.game_runs FOR SELECT TO authenticated USING (auth.uid() = user_id AND verification_status = 'verified');

CREATE POLICY "game_cosmetics_read_enabled"
  ON public.game_cosmetics FOR SELECT TO anon, authenticated USING (enabled = true);

CREATE POLICY "game_inventory_read_own"
  ON public.game_inventory FOR SELECT TO authenticated USING (auth.uid() = user_id);

-- Clients have NO INSERT/UPDATE/DELETE policies on match results, stats, ratings, or inventory.
-- The authoritative game server writes strictly using SUPABASE_SERVICE_ROLE_KEY.

COMMIT;
