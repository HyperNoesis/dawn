# Migration Rollback Plan

All three migrations in this directory are strictly **additive**. They do not alter existing Genesis profile, username, friend, or chat tables.

## Rollback Order (reverse dependency order)

Run only on a staging/development database or during an authorized maintenance window:

```sql
-- 1. Creator milestone
DROP TABLE IF EXISTS public.game_map_versions CASCADE;

-- 2. Social & safety
DROP TABLE IF EXISTS public.game_reports CASCADE;
DROP TABLE IF EXISTS public.game_blocks CASCADE;
DROP TABLE IF EXISTS public.game_invites CASCADE;

-- 3. Core tables
DROP TABLE IF EXISTS public.game_inventory CASCADE;
DROP TABLE IF EXISTS public.game_cosmetics CASCADE;
DROP TABLE IF EXISTS public.game_runs CASCADE;
DROP TABLE IF EXISTS public.game_daily_challenges CASCADE;
DROP TABLE IF EXISTS public.game_match_results CASCADE;
DROP TABLE IF EXISTS public.game_player_stats CASCADE;
DROP TABLE IF EXISTS public.game_player_profiles CASCADE;
```

## Notes
- Verify live migration history before applying to production.
- Never run destructive SQL inside automated build scripts.
- Archive `game_match_results` and `game_runs` to cold storage before dropping in production.
