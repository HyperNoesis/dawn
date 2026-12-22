# Deploy Genesis: The District (single-instance closed beta)

This project can be deployed as a **single Node.js game server**. It is not yet a horizontally scaled multi-node service. Keep the Render service at one instance; multiple active simulation owners are not yet supported.

## 1. Prepare Supabase Auth

1. Create a Supabase project.
2. In Authentication, enable Email sign-in and configure the Site URL to your deployed District URL. Set the email-confirmation policy you want for the test.
3. Copy the project URL and the public anon/publishable key. Do not use the `service_role` key in the browser.

The app has a production email/password sign-in and account-creation flow. The browser uses `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; the server verifies each access token using `SUPABASE_URL` and `SUPABASE_ANON_KEY`. The session token is held in memory, not localStorage.

## 2. Deploy to Render

1. Extract this ZIP. Push the extracted project to a Git repository you control.
2. In Render, create a **Blueprint** from that repository and select `render.yaml`.
3. Set `GAME_ALLOWED_ORIGINS` to the exact deployed HTTPS origin, for example `https://your-district.onrender.com` (no trailing slash; comma-separate additional allowed origins).
4. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`. The VITE values are public browser configuration; use only the anon/publishable key.
5. Deploy. Render builds with `npm install --include=dev && npm run build` and starts with `npm run start`.

The blueprint generates `GAME_SESSION_SECRET` and mounts a persistent disk at `/var/data`; game data is written under `/var/data/district`. Use the `/health/live` health check.

## 3. Verify the deployment

- Open `/health/live` and confirm HTTP 200.
- Open `/health/ready` and confirm HTTP 200.
- Open `/api/config` and confirm `authMode` is `supabase_jwt`.
- Create a test account, sign in, enter The Plaza, and verify a second real browser/device can join.
- Check `/api/infra/status` to confirm which adapters are active.

## 4. Local development

```bash
cp .env.example .env
npm install
npm run dev
```

For local standalone development, leave the Supabase variables empty and use the temporary callsign identity. This development identity is intentionally disabled in production.

## Production boundary

This deployment is suitable for a **single-instance closed beta** after you supply Supabase Auth configuration and verify the deployed flows. The game data store still uses a persistent local JSON repository as its primary store; the Supabase adapter mirrors selected records and is not yet the complete source of truth. Redis room leases do not route active WebSocket sessions or move room simulation between servers. Do not enable multiple web instances or describe this deployment as multi-node production. See `docs/RELEASE_READINESS.md` and `docs/PRODUCTION_MULTIPLAYER_ARCHITECTURE.md`.
