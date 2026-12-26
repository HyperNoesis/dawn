import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { DistrictGameServer } from './src/server/gameServer';
import { CloudState } from './src/server/persistence/cloudState';

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

async function bootstrap(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  const httpServer = http.createServer(app);
  if (IS_PROD && (process.env.GAME_SESSION_SECRET?.trim().length ?? 0) < 32) {
    throw new Error('Production requires GAME_SESSION_SECRET with at least 32 characters.');
  }
  if (IS_PROD && !process.env.GAME_ALLOWED_ORIGINS?.trim()) {
    throw new Error('Production requires GAME_ALLOWED_ORIGINS with explicit HTTPS origins.');
  }
  if (IS_PROD) {
    const bad = (process.env.GAME_ALLOWED_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean).filter((o) => !/^https:\/\/[^/\s]+$/.test(o) && !/^http:\/\/localhost(:\d+)?$/.test(o));
    if (bad.length) throw new Error(`GAME_ALLOWED_ORIGINS must be bare HTTPS origins (no path or trailing slash). Invalid: ${bad.join(', ')}`);
    const hasCloud = CloudState.fromEnv() !== null;
    if (!hasCloud && process.env.ALLOW_EPHEMERAL_DATA !== 'true') {
      throw new Error('Production needs SUPABASE_URL plus SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_ANON_KEY and DISTRICT_STATE_SECRET): without them player data is lost on every restart. Set ALLOW_EPHEMERAL_DATA=true only for throwaway tests.');
    }
  }
  // Rejuvini live voice: passed on to Genesis's AI service, which checks the player's sign-in and daily limit.
  app.post('/api/voice/live', async (req, res) => {
    const auth = req.get('authorization');
    if (!auth) return void res.status(401).json({ ok: false, code: 'sign_in' });
    try {
      const r = await fetch(`${process.env.SUPABASE_URL}/functions/v1/genesis-ai-v2/api/ai/live`, {
        method: 'POST', signal: AbortSignal.timeout(28000),
        headers: { 'Content-Type': 'application/json', Authorization: auth, apikey: process.env.SUPABASE_ANON_KEY ?? '' },
        body: JSON.stringify({ context: String(req.body?.context ?? '').slice(0, 1500) }),
      });
      res.status(r.status).type('application/json').send(await r.text());
    } catch {
      res.status(502).json({ ok: false, code: 'failed', error: 'Voice did not start.' });
    }
  });

  const gameServer = new DistrictGameServer();
  await gameServer.initializeInfrastructure();
  gameServer.registerRoutes(app);
  gameServer.attach(httpServer);

  // Explicit attachment download route for the standalone source ZIP
  app.get('/api/download/source-zip', (_req, res) => {
    const zipPath = path.resolve(process.cwd(), 'public', 'downloads', 'genesis-the-district-standalone.zip');
    res.download(zipPath, 'genesis-the-district-standalone.zip', (err) => {
      if (err && !res.headersSent) {
        res.status(404).json({ error: 'ZIP archive not found. Run npm run pack:zip first.' });
      }
    });
  });

  if (IS_PROD) {
    const distDir = path.resolve(process.cwd(), 'dist');
    // Vite bundles are content-hashed, so they can be cached forever.
    app.use('/assets', express.static(path.join(distDir, 'assets'), { fallthrough: true, setHeaders: (res, file) => {
      if (!file.includes(`${path.sep}district${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } }));
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`[Genesis: The District] Listening on http://${HOST}:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });

  const gracefulShutdown = async () => {
    await gameServer.shutdown();
    httpServer.close(() => process.exit(0));
  };
  process.on('SIGTERM', gracefulShutdown);
  process.on('SIGINT', gracefulShutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start Genesis: The District server:', err);
  process.exit(1);
});
